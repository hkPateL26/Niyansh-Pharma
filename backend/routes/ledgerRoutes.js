const express = require('express');
const crypto = require('crypto');
const router = express.Router();
// MySQL-backed ledger routes
const Ledger = require('../models/Ledger');
const Order = require('../models/Order');
const User = require('../models/User');
const { protect, optionalProtect, adminOnly, checkPermission } = require('../middleware/authMiddleware');
const { logAuditEvent } = require('../utils/auditLogger');
const {
  hasOverdueInvoices,
  syncUserBillingHoldByMobile,
} = require('../utils/billingSync');
const { sendPushToUser } = require('../utils/pushService');
const { dispatchEmail, dispatchUserAndAdminEmails } = require('../utils/emailService');
const {
  buildPaymentSubmittedEmails,
  buildPaymentVerificationEmail,
  buildLedgerStatementEmail,
} = require('../utils/emailTemplates');

const resolveLedgerEmail = async (ledger, reqUser = null, explicitEmail = '') => {
  const direct = String(explicitEmail || ledger?.email || reqUser?.email || '').trim().toLowerCase();
  if (direct && direct.includes('@')) return direct;
  const mob = String(ledger?.retailerMobile || '').replace(/\D/g, '').slice(-10);
  if (!mob) return '';
  try {
    const matchedUser = await User.findOne({ phone: mob, role: { $nin: ['admin', 'superadmin'] } });
    if (matchedUser?.email) return String(matchedUser.email).trim().toLowerCase();
  } catch (_) {}
  return '';
};

const round2 = (val) => Math.round((Number(val) || 0) * 100) / 100;

// Step A transition logging: never log mobile numbers, tokens, passwords, or raw URLs
const warnUnauthLedgerAccess = (req, routePattern) => {
  const hasAuthHeader = Boolean(req.headers && req.headers.authorization);
  const reason = hasAuthHeader ? 'invalid_or_expired_token' : 'missing_auth_header';
  console.warn(`[AuthAudit] ${req.method} ${routePattern} unauthenticated (reason=${reason})`);
};

const ALLOWED_METHODS = ['UPI', 'Card', 'NetBanking', 'NEFT', 'RTGS', 'Bank Transfer', 'Cheque', 'Cash'];
const PENDING_STATUSES = ['Pending Verification', 'In Clearing'];

// Compute total uncleared amount waiting for bank confirmation / cheque clearing
const computePendingClearanceTotal = (ledger) => {
  return round2(
    (ledger?.payments || [])
      .filter((p) => PENDING_STATUSES.includes(p.status))
      .reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
  );
};

// Apply cleared payment amount FIFO (or targeted invoice first) and update ledger totals
const applyPaymentToLedgerFIFO = (ledger, payAmount, targetInvoiceNumber = '') => {
  let remainingPayment = round2(payAmount);
  const invoices = ledger.invoices || [];

  // 1. Apply to targeted invoice first if specified
  if (targetInvoiceNumber) {
    const targetInv = invoices.find(
      (inv) => inv.invoiceNumber === targetInvoiceNumber && (inv.balance || 0) > 0
    );
    if (targetInv && remainingPayment > 0) {
      const unpaid = round2(targetInv.balance);
      const deduct = Math.min(unpaid, remainingPayment);
      targetInv.paidAmount = round2((targetInv.paidAmount || 0) + deduct);
      targetInv.balance = round2(unpaid - deduct);
      targetInv.status = targetInv.balance <= 0 ? 'Paid' : 'Partial';
      remainingPayment = round2(remainingPayment - deduct);
    }
  }

  // 2. Apply any remaining amount FIFO by invoice date ascending
  invoices.sort((a, b) => new Date(a.date) - new Date(b.date));
  for (const inv of invoices) {
    if ((inv.balance || 0) > 0 && remainingPayment > 0) {
      const unpaid = round2(inv.balance);
      const deduct = Math.min(unpaid, remainingPayment);
      inv.paidAmount = round2((inv.paidAmount || 0) + deduct);
      inv.balance = round2(unpaid - deduct);
      inv.status = inv.balance <= 0 ? 'Paid' : 'Partial';
      remainingPayment = round2(remainingPayment - deduct);
      if (remainingPayment <= 0) break;
    }
  }

  ledger.totalPaid = round2((ledger.totalPaid || 0) + payAmount);

  if (invoices.length > 0) {
    const sumInvoiceBalances = invoices.reduce((acc, inv) => acc + (inv.balance || 0), 0);
    ledger.outstandingBalance = Math.max(0, round2(sumInvoiceBalances));
  } else {
    ledger.outstandingBalance = Math.max(0, round2((ledger.outstandingBalance || 0) - payAmount));
  }
};

// Reverse a previously cleared payment (e.g., if a cheque bounced after tentative clearing)
const reversePaymentFromLedger = (ledger, payAmount, targetInvoiceNumber = '') => {
  let remainingReverse = round2(payAmount);
  const invoices = ledger.invoices || [];

  if (targetInvoiceNumber) {
    const targetInv = invoices.find(
      (inv) => inv.invoiceNumber === targetInvoiceNumber && (inv.paidAmount || 0) > 0
    );
    if (targetInv && remainingReverse > 0) {
      const paid = round2(targetInv.paidAmount);
      const restore = Math.min(paid, remainingReverse);
      targetInv.paidAmount = round2(paid - restore);
      targetInv.balance = round2((targetInv.balance || 0) + restore);
      targetInv.status = targetInv.paidAmount > 0 ? 'Partial' : 'Pending';
      remainingReverse = round2(remainingReverse - restore);
    }
  }

  // Reverse newest paid invoices first (LIFO reversal)
  const descInvoices = [...invoices].sort((a, b) => new Date(b.date) - new Date(a.date));
  for (const inv of descInvoices) {
    if ((inv.paidAmount || 0) > 0 && remainingReverse > 0) {
      const paid = round2(inv.paidAmount);
      const restore = Math.min(paid, remainingReverse);
      inv.paidAmount = round2(paid - restore);
      inv.balance = round2((inv.balance || 0) + restore);
      inv.status = inv.paidAmount > 0 ? 'Partial' : 'Pending';
      remainingReverse = round2(remainingReverse - restore);
      if (remainingReverse <= 0) break;
    }
  }

  ledger.totalPaid = Math.max(0, round2((ledger.totalPaid || 0) - payAmount));

  if (invoices.length > 0) {
    const sumInvoiceBalances = invoices.reduce((acc, inv) => acc + (inv.balance || 0), 0);
    ledger.outstandingBalance = Math.max(0, round2(sumInvoiceBalances));
  } else {
    ledger.outstandingBalance = round2((ledger.outstandingBalance || 0) + payAmount);
  }
};

// Keep Order paymentStatus synchronized when invoiceNumber or transactionRef maps to an Order
const syncLinkedOrderPaymentStatus = async ({ invoiceNumber, transactionRef, retailerMobile, nextStatus, paidDelta = 0 }) => {
  try {
    let order = null;
    if (invoiceNumber) {
      order = await Order.findOne({ orderNumber: invoiceNumber });
    }
    if (!order && transactionRef && retailerMobile) {
      order = await Order.findOne({ retailerMobile, paymentRef: transactionRef }).sort({ createdAt: -1 });
    }
    if (!order) return null;

    if (paidDelta !== 0) {
      order.paidAmount = Math.max(0, Math.min(order.grandTotal, round2((order.paidAmount || 0) + paidDelta)));
    }
    if (nextStatus === 'Cleared') {
      order.paymentStatus = order.paidAmount >= order.grandTotal ? 'Paid' : order.paidAmount > 0 ? 'Partially Paid' : 'Paid';
      if (order.paymentStatus === 'Paid' && order.paidAmount === 0) {
        order.paidAmount = order.grandTotal;
      }
    } else if (nextStatus === 'Bounced') {
      order.paymentStatus = 'Bounced';
    } else if (nextStatus === 'Rejected') {
      order.paymentStatus = order.paidAmount > 0 ? 'Partially Paid' : 'Pending';
    } else if (nextStatus) {
      order.paymentStatus = nextStatus;
    }
    await order.save();
    return order;
  } catch (err) {
    console.warn('Order payment sync skipped:', err.message);
    return null;
  }
};

// Helper to escape special regex characters
const escapeRegex = (str) => {
  if (!str) return '';
  return str.toString().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

// Helper to normalize phone numbers to standard 10-digit format
const cleanMobileDigits = (num) => {
  if (!num) return '';
  return num.toString().replace(/\D/g, '').replace(/^(?:91|0)(?=\d{10}$)/, '').slice(-10);
};

// Helper to find ledger matching raw or normalized 10-digit mobile
const findLedgerByMobile = async (mobileInput) => {
  const raw = (mobileInput || '').toString().trim();
  const clean = cleanMobileDigits(raw);
  return await Ledger.findOne({
    $or: [
      { retailerMobile: raw },
      { retailerMobile: clean },
    ],
  });
};

// Helper to format currency in Indian format
const formatINR = (val) => {
  const num = Number(val) || 0;
  return num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

// Helper to build statement string and WhatsApp link
const buildStatementText = (ledger) => {
  const statementDate = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  const now = new Date();
  const overdueInvoices = (ledger.invoices || []).filter(
    (inv) =>
      inv.balance > 0 &&
      (inv.status === 'Overdue' || (inv.dueDate && new Date(inv.dueDate) < now))
  );

  let overdueWarning = '';
  if (overdueInvoices.length > 0) {
    const overdueTotal = overdueInvoices.reduce((sum, inv) => sum + (inv.balance || 0), 0);
    overdueWarning = `\n\n⚠️ *OVERDUE NOTICE:* You have ${overdueInvoices.length} overdue invoice(s) totaling ₹${formatINR(overdueTotal)}. Kindly clear dues to prevent supply hold.`;
  }

  const recentInvoices = (ledger.invoices || [])
    .slice(-3)
    .map(
      (inv) =>
        `• *${inv.invoiceNumber}*: ₹${formatINR(inv.amount)} | Balance: ₹${formatINR(inv.balance)} [${inv.status}]`
    )
    .join('\n');

  const pendingClearing = computePendingClearanceTotal(ledger);
  const pendingLine = pendingClearing > 0 ? `\n• Cheques / UTR In Clearing: ₹${formatINR(pendingClearing)}` : '';
  const upiLink = `upi://pay?pa=9909923130@kotak&pn=NIYANSH%20PHARMA&am=${ledger.outstandingBalance || 0}&cu=INR&tn=Ledger%20Settlement`;

  const text = [
    '📊 *NIYANSH PHARMA • STATEMENT OF ACCOUNT*',
    `> B2B Chemist Ledger — *${ledger.shopName}*`,
    '',
    `🏪 *Pharmacy:* ${ledger.shopName}`,
    `📱 *Mobile:* ${ledger.retailerMobile}`,
    ...(ledger.gstin ? [`🪪 *GSTIN:* \`${ledger.gstin}\``] : []),
    `📅 *Statement Date:* ${statementDate}`,
    '',
    '*ACCOUNT SUMMARY*',
    `• Total Invoices: ${(ledger.invoices || []).length} (₹${formatINR(ledger.totalBilled)})`,
    `• Total Cleared Paid: ₹${formatINR(ledger.totalPaid)}${pendingLine}`,
    `• *Current Outstanding: ₹${formatINR(ledger.outstandingBalance)}*`,
    `• Credit Limit: ₹${formatINR(ledger.creditLimit)}`,
    `• Available Credit: *₹${formatINR(Math.max(0, (Number(ledger.creditLimit) || 0) - (Number(ledger.outstandingBalance) || 0)))}*${overdueWarning}`,
    '',
    '*RECENT INVOICES*',
    recentInvoices || '• No invoices recorded',
    '',
    '*INSTANT UPI SETTLEMENT (0% FEE)*',
    '• UPI ID: `9909923130@kotak`',
    `• Pay Link: ${upiLink}`,
    '',
    '📞 *Accounts Helpline:* +91 93165 66894',
    '_Niyansh Pharma Wholesale Distribution, Rajkot_'
  ].join('\n');

  return text;
};

// Helper for WhatsApp link
const buildWhatsAppUrl = (mobile, message) => {
  const cleanPhone = cleanMobileDigits(mobile) || '9316566894';
  const targetPhone = '91' + cleanPhone;
  return `https://api.whatsapp.com/send?phone=${targetPhone}&text=${encodeURIComponent(message)}`;
};

// Helper to serialize ledger consistently with sorted invoices, sorted payments, overdue metrics & pendingClearanceAmount
const serializeLedger = (ledger, userDoc = null) => {
  const obj = typeof ledger.toObject === 'function' ? ledger.toObject() : ledger;
  const sortedInvoices = [...(obj.invoices || [])].sort(
    (a, b) => new Date(b.date) - new Date(a.date)
  );
  const sortedPayments = [...(obj.payments || [])]
    .map((p) => ({ ...p, status: p.status || 'Cleared' }))
    .sort((a, b) => new Date(b.date) - new Date(a.date));

  const creditDays = Number(obj.creditDays ?? userDoc?.creditDays ?? 21) || 21;
  const creditLimit = Number(
    obj.creditLimit !== undefined && obj.creditLimit !== null
      ? obj.creditLimit
      : (userDoc?.creditLimit ?? 0)
  ) || 0;
  const outstanding = round2(Math.max(0, Number(obj.outstandingBalance ?? 0)));
  const now = new Date();
  const overdueInvoices = sortedInvoices.filter((inv) => {
    const bal = Number(inv.balance || 0);
    if (bal <= 0) return false;
    if (inv.status === 'Overdue') return true;
    if (inv.dueDate && new Date(inv.dueDate) < now) return true;
    if (inv.date) {
      const ageDays = (now.getTime() - new Date(inv.date).getTime()) / 86400000;
      if (ageDays > creditDays) return true;
    }
    return false;
  });
  const overdueCount = overdueInvoices.length;
  const overdueAmount = round2(overdueInvoices.reduce((sum, inv) => sum + Number(inv.balance || 0), 0));
  const isManualHold = Boolean(obj.isManualHold);
  const hasDuesOrOverdue = outstanding > 0 || overdueCount > 0;
  const isBillingHold = !hasDuesOrOverdue && !isManualHold
    ? false
    : Boolean(obj.isBillingHold || userDoc?.billingHold || isManualHold);
  const holdReason = !isBillingHold
    ? ''
    : String(obj.holdReason || userDoc?.billingHoldReason || '').trim();
  const availableCredit = creditLimit > 0 ? round2(Math.max(0, creditLimit - outstanding)) : 0;

  return {
    ...obj,
    creditLimit,
    creditDays,
    isBillingHold,
    billingHold: isBillingHold,
    isManualHold,
    holdReason,
    outstanding,
    availableCredit,
    overdueAmount,
    overdueCount,
    invoices: sortedInvoices,
    payments: sortedPayments,
    pendingClearanceAmount: computePendingClearanceTotal(obj),
  };
};

// @desc    Get all retailer ledgers (for Admin dashboard)
// @route   GET /api/ledger
// @access  Private / Admin with canManageLedgers
router.get('/', protect, adminOnly, checkPermission('canManageLedgers'), async (req, res) => {
  try {
    const { search, sortBy = 'updatedAt', order = 'desc', page = 1, limit = 50 } = req.query;

    const query = {};
    if (search && search.trim()) {
      const escaped = escapeRegex(search.trim());
      query.$or = [
        { shopName: { $regex: escaped, $options: 'i' } },
        { retailerMobile: { $regex: escaped, $options: 'i' } },
        { gstin: { $regex: escaped, $options: 'i' } },
      ];
    }

    const sortOrder = order === 'asc' ? 1 : -1;
    const sortObj = { [sortBy]: sortOrder };

    const skip = (parseInt(page, 10) - 1) * parseInt(limit, 10);
    const total = await Ledger.countDocuments(query);
    const ledgers = await Ledger.find(query)
      .sort(sortObj)
      .skip(skip)
      .limit(parseInt(limit, 10));

    const cleanedLedgers = ledgers
      .map(serializeLedger)
      .filter((l) => !(
        l.shopName === 'Niyansh Pharma Wholesale Operations' &&
        !(Number(l.totalBilled) > 0) &&
        !(Number(l.totalPaid) > 0) &&
        !(Number(l.outstandingBalance) > 0)
      ));

    res.json({
      success: true,
      ledgers: cleanedLedgers,
      total: Math.max(0, total - (ledgers.length - cleanedLedgers.length)),
      page: parseInt(page, 10),
      pages: Math.ceil(total / parseInt(limit, 10)),
    });
  } catch (error) {
    console.error('Get all ledgers error:', error);
    res.status(500).json({ message: 'Server error fetching ledgers', error: error.message });
  }
});

// @desc    Get all payments pending verification / cheque clearing across ledgers (Admin Queue)
// @route   GET /api/ledger/pending-payments
// @access  Private / Admin with canManageLedgers
router.get('/pending-payments', protect, adminOnly, checkPermission('canManageLedgers'), async (req, res) => {
  try {
    const { scope = 'pending' } = req.query; // 'pending' | 'bounced' | 'all'
    const ledgers = await Ledger.find({ 'payments.0': { $exists: true } }).select(
      'retailerMobile shopName gstin outstandingBalance creditLimit isBillingHold holdReason payments'
    );

    const items = [];
    let pendingVerificationCount = 0;
    let inClearingCount = 0;
    let bouncedCount = 0;
    let totalPendingAmount = 0;

    for (const ledger of ledgers) {
      for (const pmt of ledger.payments || []) {
        const st = pmt.status || 'Cleared';
        if (st === 'Pending Verification') {
          pendingVerificationCount += 1;
          totalPendingAmount = round2(totalPendingAmount + (pmt.amount || 0));
        } else if (st === 'In Clearing') {
          inClearingCount += 1;
          totalPendingAmount = round2(totalPendingAmount + (pmt.amount || 0));
        } else if (st === 'Bounced') {
          bouncedCount += 1;
        }

        const include =
          scope === 'all'
            ? st !== 'Cleared'
            : scope === 'bounced'
            ? st === 'Bounced' || st === 'Rejected'
            : PENDING_STATUSES.includes(st);

        if (include) {
          items.push({
            _id: pmt._id,
            paymentId: pmt.paymentId,
            date: pmt.date,
            amount: pmt.amount,
            method: pmt.method,
            status: st,
            transactionRef: pmt.transactionRef || '',
            bankName: pmt.bankName || '',
            ifscCode: pmt.ifscCode || '',
            chequeDate: pmt.chequeDate || null,
            isPdc: Boolean(pmt.isPdc),
            invoiceNumber: pmt.invoiceNumber || '',
            proofUrl: pmt.proofUrl || '',
            submittedBy: pmt.submittedBy || 'retailer',
            verifiedBy: pmt.verifiedBy || '',
            verifiedAt: pmt.verifiedAt || null,
            rejectionReason: pmt.rejectionReason || '',
            bounceFee: pmt.bounceFee || 0,
            notes: pmt.notes || '',
            retailerMobile: ledger.retailerMobile,
            shopName: ledger.shopName,
            gstin: ledger.gstin || '',
            outstandingBalance: ledger.outstandingBalance || 0,
            creditLimit: Number(ledger.creditLimit) || 0,
            isBillingHold: Boolean(ledger.isBillingHold),
          });
        }
      }
    }

    items.sort((a, b) => new Date(b.date) - new Date(a.date));

    res.json({
      success: true,
      items,
      summary: {
        pendingVerificationCount,
        inClearingCount,
        bouncedCount,
        totalPendingCount: pendingVerificationCount + inClearingCount,
        totalPendingAmount,
      },
    });
  } catch (error) {
    console.error('Fetch pending payments error:', error);
    res.status(500).json({ message: 'Server error fetching pending verification queue', error: error.message });
  }
});

// @desc    Record payment transaction (Zero-Fake-Payment B2B Flow: retailer submissions enter verification queue; admin entries can clear directly)
// @route   POST /api/ledger/payment
// @access  Optional Protect
router.post('/payment', optionalProtect, async (req, res) => {
  try {
    const {
      retailerMobile,
      mobile,
      paymentId,
      amount,
      method = 'UPI',
      transactionRef = '',
      bankName = '',
      ifscCode = '',
      chequeDate = null,
      isPdc = false,
      invoiceNumber = '',
      proofUrl = '',
      notes = '',
      date,
      status: requestedStatus,
    } = req.body;

    const targetMobile = (retailerMobile || mobile || '').toString().replace(/\D/g, '').slice(-10);
    if (!targetMobile || targetMobile.length !== 10) {
      return res.status(400).json({ message: 'Retailer mobile number must contain exactly 10 numeric digits' });
    }

    const isAdminActor = Boolean(
      req.user && (req.user.role === 'admin' || req.user.role === 'superadmin')
    );

    if (!req.user) {
      warnUnauthLedgerAccess(req, '/api/ledger/payment');
    }

    // Authorization guard: if authenticated as a non-admin, can only apply payments to their own mobile account
    if (req.user && !isAdminActor) {
      const userMobile = (req.user.phone || '').replace(/\D/g, '').slice(-10);
      if (!userMobile) {
        console.warn('[AuthAudit] POST /api/ledger/payment authenticated_missing_phone');
      } else if (targetMobile !== userMobile) {
        return res.status(403).json({ message: 'You are not authorized to record payments for another retailer account' });
      }
    }

    const payAmount = round2(parseFloat(amount));
    if (isNaN(payAmount) || payAmount <= 0) {
      return res.status(400).json({ message: 'Valid positive payment amount is required' });
    }

    const normalizedMethod = ALLOWED_METHODS.includes(method)
      ? method
      : method === 'Cheque / PDC'
      ? 'Cheque'
      : method === 'NEFT / RTGS'
      ? 'NEFT'
      : 'UPI';

    const cleanRef = (transactionRef || '').toString().trim();

    // Enforce real reference / cheque number on non-admin self-service submissions
    if (!isAdminActor) {
      if (normalizedMethod === 'Cheque') {
        const digitsOnly = cleanRef.replace(/\D/g, '');
        if (digitsOnly.length < 5) {
          return res.status(400).json({ message: 'Please enter a valid Cheque Number (at least 5-6 digits).' });
        }
      } else if (['UPI', 'NEFT', 'RTGS', 'Bank Transfer'].includes(normalizedMethod)) {
        if (cleanRef.length < 6) {
          return res.status(400).json({
            message: `Please enter a valid ${normalizedMethod} UTR / Transaction Reference ID (minimum 6 characters).`,
          });
        }
      }
    }

    let ledger = await findLedgerByMobile(targetMobile);
    if (!ledger) {
      return res.status(404).json({ message: `Ledger not found for retailer mobile: ${targetMobile}` });
    }

    // Determine payment lifecycle status:
    // Retailers NEVER auto-clear without Admin/Bank confirmation or signed PG webhook.
    let initialStatus = 'Pending Verification';
    if (isAdminActor) {
      initialStatus = ['Cleared', 'In Clearing', 'Pending Verification'].includes(requestedStatus)
        ? requestedStatus
        : 'Cleared';
    } else if (normalizedMethod === 'Cheque') {
      initialStatus = 'In Clearing';
    } else {
      initialStatus = 'Pending Verification';
    }

    const parsedChequeDate = chequeDate ? new Date(chequeDate) : null;
    const validChequeDate = parsedChequeDate && !isNaN(parsedChequeDate.getTime()) ? parsedChequeDate : null;
    const computedIsPdc =
      normalizedMethod === 'Cheque' &&
      (Boolean(isPdc) ||
        (validChequeDate && validChequeDate.toISOString().split('T')[0] > new Date().toISOString().split('T')[0]));

    const newPaymentId =
      paymentId || `PMT-${Date.now().toString().slice(-6)}-${crypto.randomInt(100, 1000)}`;

    const newPayment = {
      _id: newPaymentId,
      paymentId: newPaymentId,
      date: date ? new Date(date) : new Date(),
      amount: payAmount,
      method: normalizedMethod,
      status: initialStatus,
      transactionRef: cleanRef,
      bankName: (bankName || '').toString().trim(),
      ifscCode: (ifscCode || '').toString().trim().toUpperCase(),
      chequeDate: validChequeDate,
      isPdc: Boolean(computedIsPdc),
      invoiceNumber: (invoiceNumber || '').toString().trim(),
      proofUrl: (proofUrl || '').toString().trim(),
      submittedBy: isAdminActor ? 'admin' : 'retailer',
      verifiedBy: initialStatus === 'Cleared' ? (req.user?.name || req.user?.email || 'Admin') : '',
      verifiedAt: initialStatus === 'Cleared' ? new Date() : undefined,
      appliedToInvoices: initialStatus === 'Cleared',
      notes: (notes || '').toString().trim(),
    };

    if (initialStatus === 'Cleared') {
      applyPaymentToLedgerFIFO(ledger, payAmount, newPayment.invoiceNumber);
    }

    ledger.payments.push(newPayment);
    const updatedLedger = await ledger.save();

    if (newPayment.invoiceNumber || (cleanRef && initialStatus === 'Cleared')) {
      await syncLinkedOrderPaymentStatus({
        invoiceNumber: newPayment.invoiceNumber,
        transactionRef: cleanRef,
        retailerMobile: updatedLedger.retailerMobile,
        nextStatus: initialStatus,
        paidDelta: initialStatus === 'Cleared' ? payAmount : 0,
      });
    }

    if (isAdminActor) {
      logAuditEvent({
        req,
        action: 'CREATE',
        category: 'LEDGER',
        targetId: String(updatedLedger._id),
        targetName: `${updatedLedger.shopName} (${newPayment.paymentId})`,
        details: `Recorded ₹${payAmount} via ${normalizedMethod} (${initialStatus}) ref ${cleanRef || 'N/A'}`,
      });
    }

    const serializedLedger = serializeLedger(updatedLedger);

    res.json({
      success: true,
      emailStatus: { queued: true },
      message:
        initialStatus === 'Cleared'
          ? 'Payment cleared and applied to ledger successfully'
          : initialStatus === 'In Clearing'
          ? 'Cheque / PDC logged in clearing queue. Balance updates upon bank realization.'
          : 'Payment UTR submitted! Balance will clear upon bank credit verification.',
      receipt: {
        paymentId: newPayment.paymentId,
        amount: newPayment.amount,
        method: newPayment.method,
        status: newPayment.status,
        transactionRef: newPayment.transactionRef,
        bankName: newPayment.bankName,
        ifscCode: newPayment.ifscCode,
        chequeDate: newPayment.chequeDate,
        isPdc: newPayment.isPdc,
        invoiceNumber: newPayment.invoiceNumber,
        proofUrl: newPayment.proofUrl,
        date: newPayment.date,
        remainingBalance: serializedLedger.outstandingBalance,
        pendingClearanceAmount: serializedLedger.pendingClearanceAmount,
        retailerMobile: serializedLedger.retailerMobile,
        shopName: serializedLedger.shopName,
      },
      ledger: serializedLedger,
    });

    // Send responsive payment submission/receipt email to chemist + alert in background
    const reqUserSnapshot = req.user;
    const reqBodyEmail = req.body?.email || '';
    setImmediate(async () => {
      try {
        const recipientEmail = await resolveLedgerEmail(updatedLedger, reqUserSnapshot, reqBodyEmail);
        const ledgerForMail = { ...updatedLedger, email: recipientEmail };
        const { userMail, adminMail } = await buildPaymentSubmittedEmails({
          ledger: ledgerForMail,
          payment: newPayment,
          serializedLedger,
        });
        await dispatchUserAndAdminEmails({ userMail, adminMail });
      } catch (mailErr) {
        console.warn('[Ledger Payment] Background email notice:', mailErr.message);
      }
    });
  } catch (error) {
    console.error('Payment recording error:', error);
    res.status(500).json({ message: 'Server error recording payment', error: error.message });
  }
});

// @desc    Admin verifies & clears, marks bounced, or rejects a payment/cheque entry
// @route   PUT /api/ledger/:mobile/payments/:paymentId/verify
// @access  Private / Admin with canManageLedgers
router.put('/:mobile/payments/:paymentId/verify', protect, adminOnly, checkPermission('canManageLedgers'), async (req, res) => {
  try {
    const cleanMobile = cleanMobileDigits(req.params.mobile);
    const { paymentId } = req.params;
    const {
      action, // 'clear' | 'bounce' | 'reject'
      notes = '',
      rejectionReason = '',
      bounceFee = 0,
      billingHold = false,
      transactionRef,
    } = req.body;

    if (!['clear', 'bounce', 'reject'].includes(action)) {
      return res.status(400).json({ message: "Action must be 'clear', 'bounce', or 'reject'." });
    }

    const ledger = await findLedgerByMobile(cleanMobile || req.params.mobile);
    if (!ledger) {
      return res.status(404).json({ message: `Ledger not found for mobile: ${req.params.mobile}` });
    }

    const payment = (ledger.payments || []).find(
      (p) => p.paymentId === paymentId || String(p._id) === String(paymentId)
    );
    if (!payment) {
      return res.status(404).json({ message: `Payment entry ${paymentId} not found.` });
    }

    const adminName = req.user?.name || req.user?.email || 'Admin';
    const previousStatus = payment.status || 'Cleared';
    const wasApplied = payment.appliedToInvoices !== undefined ? Boolean(payment.appliedToInvoices) : previousStatus === 'Cleared';

    if (transactionRef !== undefined && transactionRef.toString().trim()) {
      payment.transactionRef = transactionRef.toString().trim();
    }

    let paidDelta = 0;

    if (action === 'clear') {
      if (previousStatus === 'Cleared' && wasApplied) {
        return res.status(400).json({ message: 'This payment is already cleared and applied.' });
      }
      applyPaymentToLedgerFIFO(ledger, payment.amount, payment.invoiceNumber);
      payment.status = 'Cleared';
      payment.appliedToInvoices = true;
      payment.verifiedBy = adminName;
      payment.verifiedAt = new Date();
      payment.rejectionReason = '';
      if (notes) payment.notes = notes;
      paidDelta = payment.amount;

      // Auto-release hold if account was only held for dues and now cleared
      const stillHasOverdue = hasOverdueInvoices(ledger.invoices, ledger.creditDays);
      if (ledger.outstandingBalance <= 0 && !stillHasOverdue && !ledger.isManualHold) {
        ledger.isBillingHold = false;
        ledger.holdReason = '';
      }
    } else {
      const nextStatus = action === 'bounce' ? 'Bounced' : 'Rejected';
      if (wasApplied) {
        reversePaymentFromLedger(ledger, payment.amount, payment.invoiceNumber);
        paidDelta = -payment.amount;
      }

      payment.status = nextStatus;
      payment.appliedToInvoices = false;
      payment.verifiedBy = adminName;
      payment.verifiedAt = new Date();
      payment.rejectionReason =
        rejectionReason?.trim() ||
        (action === 'bounce'
          ? 'Cheque dishonoured / returned by clearing bank'
          : 'Transaction reference not matched in bank statement');
      if (notes) payment.notes = notes;

      const parsedFee = Math.max(0, round2(parseFloat(bounceFee) || 0));
      if (action === 'bounce' && parsedFee > 0) {
        payment.bounceFee = parsedFee;
        const chargeInvNum = `CHG-BNCE-${Date.now().toString().slice(-5)}`;
        ledger.invoices.push({
          invoiceNumber: chargeInvNum,
          date: new Date(),
          dueDate: new Date(),
          amount: parsedFee,
          paidAmount: 0,
          balance: parsedFee,
          status: 'Overdue',
        });
        ledger.totalBilled = round2((ledger.totalBilled || 0) + parsedFee);
        ledger.outstandingBalance = round2((ledger.outstandingBalance || 0) + parsedFee);
      }

      if (action === 'bounce' && billingHold) {
        ledger.isBillingHold = true;
        ledger.isManualHold = false;
        ledger.holdReason = `Cheque ${payment.transactionRef || payment.paymentId} bounced (${payment.rejectionReason})`;
      }
    }

    const updatedLedger = await ledger.save();

    let holdAutoReleased = false;
    try {
      if (action === 'clear') {
        const stillHasOverdue = hasOverdueInvoices(updatedLedger.invoices, updatedLedger.creditDays);
        if ((Number(updatedLedger.outstandingBalance) || 0) <= 0 && !stillHasOverdue && !updatedLedger.isManualHold) {
          await syncUserBillingHoldByMobile(updatedLedger.retailerMobile, false, '');
          holdAutoReleased = true;
        }
      } else if (action === 'bounce' && billingHold) {
        await syncUserBillingHoldByMobile(updatedLedger.retailerMobile, true, updatedLedger.holdReason);
      }
    } catch (userHoldSyncErr) {
      console.warn('Notice: User billingHold sync skipped:', userHoldSyncErr.message);
    }

    await syncLinkedOrderPaymentStatus({
      invoiceNumber: payment.invoiceNumber,
      transactionRef: payment.transactionRef,
      retailerMobile: updatedLedger.retailerMobile,
      nextStatus: payment.status,
      paidDelta,
    });

    logAuditEvent({
      req,
      action: 'STATUS_CHANGE',
      category: 'LEDGER',
      targetId: String(updatedLedger._id),
      targetName: `${updatedLedger.shopName} • ${payment.paymentId}`,
      details: `${action.toUpperCase()} ₹${payment.amount} (${payment.method} ${payment.transactionRef || ''}) — ${payment.rejectionReason || 'Verified by accounts'}`,
    });

    const serialized = serializeLedger(updatedLedger);

    // Notify chemist by email when admin verifies, clears, bounces, or rejects a payment
    let emailStatus = { sent: false };
    try {
      const recipientEmail = await resolveLedgerEmail(updatedLedger, null, req.body?.email || '');
      if (recipientEmail) {
        const verifyMail = await buildPaymentVerificationEmail({
          ledger: updatedLedger,
          payment,
          serializedLedger: serialized,
          action,
        });
        try {
          const mailRes = await dispatchEmail({
            to: recipientEmail,
            subject: verifyMail.subject,
            html: verifyMail.html,
            relayPayload: { type: 'payment_verify', paymentId: payment.paymentId, action },
          });
          emailStatus = {
            sent: Boolean(mailRes?.success),
            method: mailRes?.method || null,
            error: mailRes?.error || null,
            to: recipientEmail,
          };
          if (!mailRes?.success) {
            console.error('[Ledger Verify] Email failed:', mailRes?.error);
          }
        } catch (mailErr) {
          console.error('[Ledger Verify] Email dispatch error:', mailErr.message);
          emailStatus = { sent: false, error: mailErr.message, to: recipientEmail };
        }
      }
    } catch (mailErr) {
      console.warn('[Ledger Verify] Email notice:', mailErr.message);
    }

    // Non-blocking FCM push notification for payment verification
    const payPushTarget = updatedLedger.userId || updatedLedger.retailerMobile;
    const payAmtFormatted = formatINR(payment.amount);
    const payPushTitle =
      action === 'clear'
        ? 'Payment Verified & Cleared'
        : action === 'bounce'
        ? 'Cheque Bounced — Action Required'
        : 'Payment Verification Rejected';
    const payPushBody =
      action === 'clear'
        ? `₹${payAmtFormatted} cleared in your ledger.${holdAutoReleased ? ' Billing hold released!' : ''}`
        : action === 'bounce'
        ? `Cheque ${payment.paymentId} (₹${payAmtFormatted}) bounced.${billingHold ? ' Account placed on billing hold.' : ''}`
        : `Payment ${payment.paymentId} (₹${payAmtFormatted}) rejected: ${payment.rejectionReason || 'Reference mismatch'}.`;
    void sendPushToUser(payPushTarget, {
      title: payPushTitle,
      body: payPushBody,
      channelId: 'payments',
      data: { screen: 'ledger' },
    }).catch((pushErr) => console.warn('[Push Payment Verify]', pushErr.message));

    res.json({
      success: true,
      emailStatus,
      message:
        action === 'clear'
          ? `Payment ${payment.paymentId} cleared! ₹${payment.amount} deducted FIFO.`
          : action === 'bounce'
          ? `Cheque ${payment.paymentId} marked as BOUNCED.`
          : `Submission ${payment.paymentId} marked as Rejected.`,
      payment,
      ledger: serialized,
    });
  } catch (error) {
    console.error('Payment verification error:', error);
    res.status(500).json({ message: 'Server error updating payment verification status', error: error.message });
  }
});

// @desc    Toggle retailer billing hold status
// @route   PUT /api/ledger/:mobile/hold
// @access  Private / Admin with canManageLedgers
router.put('/:mobile/hold', protect, adminOnly, checkPermission('canManageLedgers'), async (req, res) => {
  try {
    const cleanMobile = cleanMobileDigits(req.params.mobile);
    const { isBillingHold, holdReason = '' } = req.body;
    const ledger = await findLedgerByMobile(cleanMobile || req.params.mobile);
    if (!ledger) {
      return res.status(404).json({ message: 'Ledger not found' });
    }
    const holdEnabled = Boolean(isBillingHold);
    ledger.isBillingHold = holdEnabled;
    ledger.isManualHold = holdEnabled;
    ledger.holdReason = holdEnabled ? (holdReason || 'Placed on hold by Accounts Desk') : '';
    const updated = await ledger.save();
    try {
      await syncUserBillingHoldByMobile(updated.retailerMobile, updated.isBillingHold, updated.holdReason);
    } catch (userHoldSyncErr) {
      console.warn('Notice: User billingHold sync skipped:', userHoldSyncErr.message);
    }

    logAuditEvent({
      req,
      action: 'STATUS_CHANGE',
      category: 'LEDGER',
      targetId: String(updated._id),
      targetName: updated.shopName,
      details: ledger.isBillingHold ? `Hold enabled: ${ledger.holdReason}` : 'Billing hold released',
    });

    // Non-blocking FCM push notification for billing hold placed / released
    void sendPushToUser(updated.userId || updated.retailerMobile, {
      title: updated.isBillingHold ? 'Account Billing Hold Placed' : 'Billing Hold Released!',
      body: updated.isBillingHold
        ? `Billing hold enabled: ${updated.holdReason || 'Contact Accounts Desk.'}`
        : 'Your Niyansh Pharma account is active again. You can now place orders.',
      channelId: 'payments',
      data: { screen: 'ledger' },
    }).catch((pushErr) => console.warn('[Push Hold Toggle]', pushErr.message));

    res.json({ success: true, ledger: serializeLedger(updated) });
  } catch (error) {
    res.status(500).json({ message: 'Failed to update hold status', error: error.message });
  }
});

// @desc    Generate and send formatted ledger statement via WhatsApp/Email
// @route   POST /api/ledger/send-statement
// @access  Public (Step A: optionalProtect + warning-only logging)
router.post('/send-statement', optionalProtect, async (req, res) => {
  try {
    if (!req.user) {
      warnUnauthLedgerAccess(req, '/api/ledger/send-statement');
    }
    const { retailerMobile, mobile, channel = 'whatsapp', email: explicitEmail = '', sendEmail = false } = req.body;

    const targetMobile = (retailerMobile || mobile || '').toString().replace(/\D/g, '').slice(-10);
    if (!targetMobile || targetMobile.length !== 10) {
      return res.status(400).json({ message: 'Retailer mobile number must contain exactly 10 numeric digits' });
    }

    const ledger = await findLedgerByMobile(targetMobile);
    if (!ledger) {
      return res.status(404).json({ message: `Ledger not found for retailer mobile: ${targetMobile}` });
    }

    const serialized = serializeLedger(ledger);
    const statementText = buildStatementText(ledger);
    const whatsappUrl = buildWhatsAppUrl(ledger.retailerMobile, statementText);

    const wantsEmail =
      Boolean(sendEmail) ||
      ['email', 'both'].includes(String(channel || '').toLowerCase()) ||
      Boolean(explicitEmail);

    let emailSent = false;
    let emailMethod = null;
    let emailError = null;
    let recipientEmail = '';

    if (wantsEmail) {
      recipientEmail = await resolveLedgerEmail(ledger, null, explicitEmail);
      if (!recipientEmail) {
        emailError = 'No email address registered for this chemist ledger.';
      } else {
        const stmtMail = await buildLedgerStatementEmail({ ledger, serializedLedger: serialized });
        try {
          const mailRes = await dispatchEmail({
            to: recipientEmail,
            subject: stmtMail.subject,
            html: stmtMail.html,
            text: statementText,
            relayPayload: { type: 'ledger_statement', mobile: ledger.retailerMobile },
          });
          emailSent = Boolean(mailRes?.success);
          emailMethod = mailRes?.method || null;
          emailError = mailRes?.error || null;
          if (!mailRes?.success) {
            console.error('[Ledger Statement] Email failed:', mailRes?.error);
          }
        } catch (mailErr) {
          console.error('[Ledger Statement] Email dispatch error:', mailErr.message);
          emailSent = false;
          emailMethod = null;
          emailError = mailErr.message;
        }
      }
    }

    res.json({
      success: true,
      channel,
      emailSent,
      emailMethod,
      emailError,
      recipientEmail,
      statementText,
      whatsappUrl,
      retailer: {
        shopName: ledger.shopName,
        retailerMobile: ledger.retailerMobile,
        email: recipientEmail || ledger.email || '',
        outstandingBalance: serialized.outstandingBalance,
        totalBilled: serialized.totalBilled,
        totalPaid: serialized.totalPaid,
      },
    });
  } catch (error) {
    console.error('Send statement error:', error);
    res.status(500).json({ message: 'Server error generating statement', error: error.message });
  }
});

// @desc    Get retailer ledger by mobile number (creates initial if not found)
// @route   GET /api/ledger/:mobile
// @access  Optional Protect
router.get('/:mobile', optionalProtect, async (req, res) => {
  try {
    const rawMobile = req.params.mobile.trim();
    const cleanMobile = cleanMobileDigits(rawMobile);
    if (cleanMobile.length !== 10) {
      return res.status(400).json({ message: 'Retailer mobile number must contain exactly 10 numeric digits' });
    }

    if (!req.user) {
      warnUnauthLedgerAccess(req, '/api/ledger/:mobile');
    }

    // Authorization guard: if authenticated as a non-admin, can only view their own ledger
    if (req.user && req.user.role !== 'admin' && req.user.role !== 'superadmin') {
      const userMobile = (req.user.phone || '').replace(/\D/g, '').slice(-10);
      if (!userMobile) {
        console.warn('[AuthAudit] GET /api/ledger/:mobile authenticated_missing_phone');
      } else if (cleanMobile !== userMobile) {
        return res.status(403).json({ message: 'Not authorized to view another retailer ledger' });
      }
    }

    let ledger = await findLedgerByMobile(rawMobile);
    const User = require('../models/User');
    const userDoc = req.user?._id
      ? req.user
      : await User.findOne({ $or: [{ phone: cleanMobile }, { phone: rawMobile }] }).catch(() => null);

    if (!ledger) {
      // Auto-create initial dynamic ledger for this retailer (no static demo fixtures)
      const shopName = req.query.shopName || userDoc?.companyName || `Retailer ${cleanMobile}`;
      const email = req.query.email || userDoc?.email || '';
      const gstin = req.query.gstin || userDoc?.gstin || '';
      const creditLimit = req.query.creditLimit !== undefined
        ? (parseFloat(req.query.creditLimit) || 0)
        : (Number(userDoc?.creditLimit) || 0);

      ledger = new Ledger({
        retailerMobile: cleanMobile,
        shopName,
        email,
        gstin,
        totalBilled: 0,
        totalPaid: 0,
        outstandingBalance: 0,
        creditLimit,
        invoices: [],
        payments: [],
      });

      await ledger.save();
    }

    // Dynamic stale-hold auto-clear on read when zero dues/overdue and not an explicit manual Admin hold
    const serialized = serializeLedger(ledger, userDoc);
    if (serialized.outstanding <= 0 && serialized.overdueCount === 0 && !serialized.isManualHold) {
      if (ledger.isBillingHold || ledger.holdReason) {
        ledger.isBillingHold = false;
        ledger.holdReason = '';
        await ledger.save().catch(() => {});
      }
      if (userDoc?.billingHold || userDoc?.billingHoldReason) {
        await syncUserBillingHoldByMobile(cleanMobile, false, '').catch(() => {});
        if (userDoc) {
          userDoc.billingHold = false;
          userDoc.billingHoldReason = '';
        }
      }
    }

    res.json({
      success: true,
      ledger: serializeLedger(ledger, userDoc),
    });
  } catch (error) {
    console.error('Get ledger by mobile error:', error);
    res.status(500).json({ message: 'Server error fetching retailer ledger', error: error.message });
  }
});

module.exports = router;
