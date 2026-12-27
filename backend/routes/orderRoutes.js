const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const isValidObjectId = (id) => typeof id === 'string' && /^[a-fA-F0-9]{24}$/.test(id);
const Order = require('../models/Order');
const Ledger = require('../models/Ledger');
const User = require('../models/User');
const Product = require('../models/Product');
const { getPool } = require('../config/db');
const { invalidateTableCache } = require('../config/mysqlModel');
const { protect, optionalProtect, adminOnly, checkPermission } = require('../middleware/authMiddleware');
const { computeOrderLinePricing } = require('../utils/ptrVisibility');
const { logAuditEvent } = require('../utils/auditLogger');
const {
  round2,
  cleanMobile10,
  getOverdueSummary,
  hasOverdueInvoices,
  syncUserBillingHoldByMobile,
} = require('../utils/billingSync');

// Helper to find ledger matching raw or normalized 10-digit mobile (+91 / spaces / dashes safe)
const findLedgerByMobileNormalized = async (mobileInput) => {
  const raw = String(mobileInput || '').trim();
  const clean10 = cleanMobile10(raw);
  if (!clean10 && !raw) return null;
  const orClauses = [];
  if (raw) orClauses.push({ retailerMobile: raw });
  if (clean10) {
    orClauses.push(
      { retailerMobile: clean10 },
      { retailerMobile: `+91${clean10}` },
      { retailerMobile: `91${clean10}` },
      { retailerMobile: `0${clean10}` },
      { retailerMobile: { $regex: clean10.split('').join('[^0-9]*') } }
    );
  }
  return Ledger.findOne({ $or: orClauses });
};

const readSafeStockBoxes = (prod) => {
  if (!prod || prod.stockQuantity === undefined || prod.stockQuantity === null || prod.stockQuantity === '') {
    return 0;
  }
  const n = Number(prod.stockQuantity);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
};

// Atomically deduct box stock per product; rolls back prior deductions if any line runs short.
const deductOrderStockAtomically = async (deductions) => {
  const pool = getPool();
  const applied = [];
  const nowIso = new Date().toISOString();
  try {
    for (const [productId, info] of deductions.entries()) {
      const [result] = await pool.query(
        'UPDATE `products` SET `stockQuantity` = COALESCE(`stockQuantity`, 0) - ?, `inStock` = CASE WHEN (COALESCE(`stockQuantity`, 0) - ?) > 0 THEN 1 ELSE 0 END, `updatedAt` = ? WHERE `_id` = ? AND COALESCE(`inStock`, 1) != 0 AND COALESCE(`stockQuantity`, 0) >= ?',
        [info.boxes, info.boxes, nowIso, productId, info.boxes]
      );
      if (!result || result.affectedRows !== 1) {
        // Roll back previously deducted items
        for (const prev of applied) {
          await pool
            .query(
              'UPDATE `products` SET `stockQuantity` = COALESCE(`stockQuantity`, 0) + ?, `inStock` = 1, `updatedAt` = ? WHERE `_id` = ?',
              [prev.boxes, new Date().toISOString(), prev.productId]
            )
            .catch(() => {});
        }
        invalidateTableCache('products');
        return { ok: false, failedName: info.name };
      }
      applied.push({ productId, boxes: info.boxes });
    }
    if (applied.length > 0) invalidateTableCache('products');
    return { ok: true, applied };
  } catch (err) {
    for (const prev of applied) {
      await pool
        .query(
          'UPDATE `products` SET `stockQuantity` = COALESCE(`stockQuantity`, 0) + ?, `inStock` = 1, `updatedAt` = ? WHERE `_id` = ?',
          [prev.boxes, new Date().toISOString(), prev.productId]
        )
        .catch(() => {});
    }
    invalidateTableCache('products');
    throw err;
  }
};

const rollbackDeductedStock = async (applied = []) => {
  if (!applied.length) return;
  const pool = getPool();
  const nowIso = new Date().toISOString();
  for (const prev of applied) {
    await pool
      .query(
        'UPDATE `products` SET `stockQuantity` = COALESCE(`stockQuantity`, 0) + ?, `inStock` = 1, `updatedAt` = ? WHERE `_id` = ?',
        [prev.boxes, nowIso, prev.productId]
      )
      .catch(() => {});
  }
  invalidateTableCache('products');
};

const restoreOrderStock = async (items = []) => {
  const toRestore = [];
  for (const it of Array.isArray(items) ? items : []) {
    const pid = it?.product ? String(it.product).trim() : '';
    const boxes = Math.max(0, parseInt(it?.boxes, 10) || 0);
    if (isValidObjectId(pid) && boxes > 0) {
      toRestore.push({ productId: pid, boxes });
    }
  }
  await rollbackDeductedStock(toRestore);
};
const { sendPushToUser } = require('../utils/pushService');
const { dispatchEmail, dispatchUserAndAdminEmails } = require('../utils/emailService');
const { buildOrderCreatedEmails, buildOrderDispatchTrackingEmail, buildOrderCancelledEmails } = require('../utils/emailTemplates');

// Helper to escape special regex characters
const escapeRegex = (str) => {
  if (!str) return '';
  return str.toString().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

// Helper to generate unique Niyansh Tracking ID (e.g., NP-TRK-849201-4732)
const generateTrackingIdCandidate = () => {
  const ts = Date.now().toString().slice(-6);
  const rand = crypto.randomInt(1000, 10000);
  return `NP-TRK-${ts}-${rand}`;
};

const ensureUniqueTrackingId = async () => {
  for (let i = 0; i < 6; i++) {
    const candidate = generateTrackingIdCandidate();
    const exists = await Order.exists({
      $or: [{ trackingId: candidate }, { 'dispatchDetails.trackingId': candidate }],
    });
    if (!exists) return candidate;
  }
  return `NP-TRK-${Date.now().toString().slice(-8)}-${crypto.randomInt(100, 1000)}`;
};

// Helper to validate and normalize 3-mode dispatch payload (In Person / Courier / Transport)
const normalizeAndValidateDispatchDetails = async (rawDetails, existingTrackingId = '', actorName = 'Admin') => {
  if (!rawDetails || typeof rawDetails !== 'object') {
    return { error: 'Dispatch details are required.' };
  }

  const mode = String(rawDetails.mode || '').trim();
  const validModes = ['in_person', 'courier', 'transport'];
  if (!validModes.includes(mode)) {
    return { error: 'Please select a valid dispatch mode: In Person, Courier, or Transport.' };
  }

  const todayIso = new Date().toISOString().split('T')[0];
  const dispatchDate = String(rawDetails.dispatchDate || todayIso).trim();
  if (!dispatchDate) {
    return { error: 'Dispatch date is required.' };
  }

  const base = {
    mode,
    personName: '',
    contact: '',
    courierName: '',
    trackingId: '',
    transportName: '',
    biltyNo: '',
    dispatchDate,
    dispatchedAt: new Date(),
    dispatchedBy: actorName || 'Admin',
  };

  if (mode === 'in_person') {
    const personName = String(rawDetails.personName || '').trim();
    const rawContact = String(rawDetails.contact || '').trim();
    const cleanDigits = rawContact.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');

    if (!personName) {
      return { error: 'Person Name is required for In Person dispatch.' };
    }
    if (cleanDigits.length !== 10) {
      return { error: 'Please enter a valid 10-digit Contact number for In Person dispatch.' };
    }

    base.personName = personName;
    base.contact = cleanDigits;
    return {
      dispatchDetails: base,
      deliveryMethodLabel: `In Person (${personName})`,
    };
  }

  if (mode === 'courier') {
    const courierName = String(rawDetails.courierName || '').trim();
    let courierTrackingId = String(rawDetails.trackingId || '').trim();

    if (!courierName) {
      return { error: 'Courier Name is required for Courier dispatch.' };
    }
    if (!courierTrackingId) {
      courierTrackingId = existingTrackingId || (await ensureUniqueTrackingId());
    }

    base.courierName = courierName;
    base.trackingId = courierTrackingId;
    return {
      dispatchDetails: base,
      deliveryMethodLabel: `Courier (${courierName})`,
    };
  }

  // mode === 'transport'
  const transportName = String(rawDetails.transportName || '').trim();
  const biltyNo = String(rawDetails.biltyNo || '').trim();

  if (!transportName) {
    return { error: 'Transport Name is required for Transport dispatch.' };
  }
  if (!biltyNo) {
    return { error: 'Bilty No is required for Transport dispatch.' };
  }

  base.transportName = transportName;
  base.biltyNo = biltyNo;
  return {
    dispatchDetails: base,
    deliveryMethodLabel: `Transport (${transportName})`,
  };
};

// Helper to format dispatch details for WhatsApp notifications
const formatDispatchWhatsAppLines = (order) => {
  const lines = [];
  if (order.trackingId) {
    lines.push(`*Tracking ID:* ${order.trackingId}`);
  }
  const dd = order.dispatchDetails;
  if (dd && dd.mode) {
    if (dd.mode === 'in_person') {
      lines.push(`*Dispatch Type:* In Person`);
      if (dd.personName) lines.push(`*Person Name:* ${dd.personName}`);
      if (dd.contact) lines.push(`*Contact:* ${dd.contact}`);
      if (dd.dispatchDate) lines.push(`*Dispatch Date:* ${dd.dispatchDate}`);
    } else if (dd.mode === 'courier') {
      lines.push(`*Dispatch Type:* Courier`);
      if (dd.courierName) lines.push(`*Courier Name:* ${dd.courierName}`);
      if (dd.trackingId) lines.push(`*Courier Tracking ID:* ${dd.trackingId}`);
      if (dd.dispatchDate) lines.push(`*Dispatch Date:* ${dd.dispatchDate}`);
    } else if (dd.mode === 'transport') {
      lines.push(`*Dispatch Type:* Transport`);
      if (dd.transportName) lines.push(`*Transport Name:* ${dd.transportName}`);
      if (dd.biltyNo) lines.push(`*Bilty No:* ${dd.biltyNo}`);
      if (dd.dispatchDate) lines.push(`*Dispatch Date:* ${dd.dispatchDate}`);
    }
  }
  return lines.length > 0 ? '\n' + lines.join('\n') : '';
};

const formatINRStr = (val) =>
  `₹${(Number(val) || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

// Helper to generate WhatsApp B2B order text payload
const generateWhatsAppOrderMessage = (order) => {
  const dateStr = new Date(order.createdAt || Date.now()).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const formattedItems = (order.items || [])
    .map((item, idx) => {
      const companyStr = item.company ? ` _(${item.company})_` : '';
      const unitPriceStr = formatINRStr(item.unitPrice || 0);
      const itemTotalStr = formatINRStr(item.itemTotal || 0);
      const bonusStr = Number(item.bonusUnits) > 0 ? ` • 🎁 *+${item.bonusUnits} Free*` : '';
      return `${idx + 1}. *${item.productName}*${companyStr}\n   ▸ Qty: ${item.boxes} Box${item.boxes > 1 ? 'es' : ''} (${item.totalUnits} Units) • PTR: ${unitPriceStr}${bonusStr}\n   ▸ Line Total: *${itemTotalStr}*`;
    })
    .join('\n');

  const lines = [
    '📦 *NIYANSH PHARMA • B2B WHOLESALE ORDER*',
    `> Prepared for *${order.shopName}*`,
    '',
    `📄 *Order No:* \`${order.orderNumber}\``,
    ...(order.trackingId ? [`🔖 *Track ID:* \`${order.trackingId}\``] : []),
    `🏪 *Pharmacy:* ${order.shopName}`,
    `📱 *Mobile:* +91 ${order.retailerMobile}`,
    ...(order.gstin ? [`🪪 *GSTIN:* \`${order.gstin}\``] : []),
    ...(order.drugLicense ? [`📋 *Drug License:* ${order.drugLicense}`] : []),
    ...(order.deliveryAddress || order.city || order.pincode
      ? [`📍 *Delivery:* ${[order.deliveryAddress, order.city, order.pincode].filter(Boolean).join(', ')}`]
      : []),
    `📅 *Date:* ${dateStr}`,
  ];

  const trackingAndDispatchLines = formatDispatchWhatsAppLines(order).trim();
  if (trackingAndDispatchLines || order.deliveryMethod) {
    lines.push('', '*DISPATCH & TRACKING*');
    if (order.deliveryMethod) lines.push(`▸ Delivery Mode: ${order.deliveryMethod}`);
    if (trackingAndDispatchLines) lines.push(trackingAndDispatchLines);
  }

  lines.push('', `*ORDERED ITEMS (${(order.items || []).length})*`, formattedItems, '', '*COMMERCIAL SUMMARY*');
  lines.push(`• Taxable Subtotal: ${formatINRStr(order.subTotal || 0)}`);
  lines.push(`• GST Tax: ${formatINRStr(order.gstAmount || 0)}`);
  if (order.discountAmount && order.discountAmount > 0) {
    lines.push(`• Scheme Discount: -${formatINRStr(order.discountAmount)}`);
  }
  lines.push(`💰 *Grand Total: ${formatINRStr(order.grandTotal || 0)}*`);
  if (order.paymentMethod) {
    lines.push(`💳 *Payment Mode:* ${order.paymentMethod}${order.paymentRef ? ` (Ref: \`${order.paymentRef}\`)` : ''}`);
  }
  lines.push(`📌 *Order Status:* *${order.orderStatus || 'Booked'}* • *Payment:* *${order.paymentStatus || 'Pending'}*`);
  if (order.orderNotes) {
    lines.push(`📝 *Notes:* ${order.orderNotes}`);
  }
  lines.push(
    '',
    `🔗 *Track Live Order:* https://niyanshpharma.com/order-confirmation/${encodeURIComponent(order.orderNumber)}`,
    '📞 *Wholesale Support:* +91 93165 66894',
    '_Niyansh Pharma • WHO-GMP Wholesale Distributor, Rajkot_'
  );

  return lines.join('\n');
};

// Helper to build WhatsApp direct link
const buildWhatsAppUrl = (destinationWhatsApp, message) => {
  const cleanPhone = (destinationWhatsApp || '9316566894')
    .toString()
    .replace(/\D/g, '')
    .replace(/^91/, '');
  const targetPhone = '91' + (cleanPhone || '9316566894');
  return `https://api.whatsapp.com/send?phone=${targetPhone}&text=${encodeURIComponent(message)}`;
};

// @desc    Create a new B2B Order & generate WhatsApp dispatch payload
// @route   POST /api/orders
// @access  Public / Optional Auth
router.post('/', optionalProtect, async (req, res) => {
  if (!req.user) {
    const reason = req.headers && req.headers.authorization ? 'invalid_or_expired_token' : 'missing_auth_header';
    console.warn(`[AuthAudit] POST /api/orders unauthenticated (reason=${reason})`);
  }
  try {
    const {
      shopName,
      retailerMobile,
      retailerEmail,
      gstin,
      drugLicense = '',
      deliveryAddress = '',
      city = '',
      pincode = '',
      deliveryMethod = 'Cold-Chain Wholesale Dispatch',
      paymentMethod = 'Credit Terms (21 Days)',
      paymentRef = '',
      paidAmount = 0,
      paymentProof = null,
      orderNotes = '',
      destinationWhatsApp = '9316566894',
      items,
      discountAmount = 0,
      deliveryCharge = 0,
      paymentStatus = 'Pending',
      orderStatus = 'Booked',
    } = req.body;

    if (!shopName || !retailerMobile) {
      return res.status(400).json({ message: 'Shop name and retailer mobile are required' });
    }

    const cleanMobile = retailerMobile.toString().replace(/\D/g, '').replace(/^91/, '').slice(-10);
    if (cleanMobile.length !== 10) {
      return res.status(400).json({ message: 'Retailer mobile number must contain exactly 10 numeric digits' });
    }

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Order must contain at least one item' });
    }

    // Batch-fetch products so server enforces authoritative PTR vs MRP billing rules
    const productIds = items
      .map((it) => it.product)
      .filter((id) => isValidObjectId(id));
    const dbProducts = productIds.length
      ? await Product.find({ _id: { $in: [...new Set(productIds)] } }).lean()
      : [];
    const productMap = new Map(dbProducts.map((p) => [String(p._id), p]));

    // Fallback lookup by SKU or exact name for items missing valid product IDs
    const missingItems = items.filter((it) => !(isValidObjectId(it.product) && productMap.has(String(it.product))));
    const fallbackByName = new Map();
    const fallbackBySku = new Map();
    if (missingItems.length > 0) {
      const orClauses = [];
      for (const m of missingItems) {
        const skuClean = String(m.sku || '').trim();
        const nameClean = String(m.productName || m.name || '').trim();
        if (skuClean) orClauses.push({ sku: skuClean });
        if (nameClean) orClauses.push({ name: { $regex: `^${escapeRegex(nameClean)}$` } });
      }
      if (orClauses.length > 0) {
        const extraProducts = await Product.find({ $or: orClauses }).lean();
        for (const ep of extraProducts || []) {
          if (ep.sku) fallbackBySku.set(String(ep.sku).trim().toLowerCase(), ep);
          if (ep.name) fallbackByName.set(String(ep.name).trim().toLowerCase(), ep);
        }
      }
    }

    const isAdminActor = Boolean(req.user && (req.user.role === 'admin' || req.user.role === 'superadmin'));

    // Process and calculate items (reject unpriced / ₹0, out-of-stock, insufficient-stock, and below-MOQ items)
    let calculatedSubTotal = 0;
    let calculatedGstAmount = 0;
    const unpricedItems = [];
    const requestedBoxesByProduct = new Map();
    const resolvedProductById = new Map();

    const processedItems = items.map((item) => {
      const boxes = Math.max(1, parseInt(item.boxes, 10) || 1);
      const unitsPerBox = Math.max(1, parseInt(item.unitsPerBox, 10) || 10);
      const totalUnits = item.totalUnits ? parseInt(item.totalUnits, 10) : boxes * unitsPerBox;
      const skuKey = String(item.sku || '').trim().toLowerCase();
      const nameKey = String(item.productName || item.name || '').trim().toLowerCase();
      const dbProduct =
        (isValidObjectId(item.product) ? productMap.get(String(item.product)) : null) ||
        (skuKey ? fallbackBySku.get(skuKey) : null) ||
        (nameKey ? fallbackByName.get(nameKey) : null) ||
        null;

      const pricing = computeOrderLinePricing(dbProduct, req.user, boxes, unitsPerBox, totalUnits, item);
      const resolvedName = item.productName || item.name || dbProduct?.name || 'Pharma Product';

      if (!(Number(pricing.unitPrice) > 0) || !(Number(pricing.itemTotal) > 0)) {
        unpricedItems.push(resolvedName);
      }

      if (dbProduct && dbProduct._id) {
        const pid = String(dbProduct._id);
        resolvedProductById.set(pid, { prod: dbProduct, name: resolvedName });
        const prevEntry = requestedBoxesByProduct.get(pid) || { boxes: 0, name: resolvedName, minMoq: 0 };
        const prodMoq = Number(dbProduct.minReorderQty) > 0 ? Math.floor(Number(dbProduct.minReorderQty)) : 0;
        requestedBoxesByProduct.set(pid, {
          boxes: prevEntry.boxes + boxes,
          name: resolvedName,
          minMoq: Math.max(prevEntry.minMoq, prodMoq),
        });
      }

      calculatedSubTotal += pricing.itemTotal;
      calculatedGstAmount += pricing.itemGst;

      return {
        product: dbProduct?._id ? String(dbProduct._id) : (isValidObjectId(item.product) ? item.product : null),
        productName: resolvedName,
        company: item.company || dbProduct?.company || 'DAXIA',
        form: item.form || dbProduct?.form || 'Tablet',
        packing: item.packing || dbProduct?.packing || '',
        composition: item.composition || dbProduct?.composition || '',
        hsnCode: item.hsnCode || dbProduct?.hsnCode || '30049099',
        scheme: item.scheme || dbProduct?.scheme || '',
        bonusUnits: Math.max(0, parseInt(item.bonusUnits, 10) || 0),
        boxes,
        unitsPerBox,
        totalUnits,
        unitPrice: pricing.unitPrice,
        mrp: pricing.mrp,
        pricingMode: pricing.pricingMode,
        gstRate: pricing.gstRate,
        itemTotal: pricing.itemTotal,
      };
    });

    if (unpricedItems.length > 0) {
      return res.status(400).json({
        message: `Cannot place order: pricing is unavailable or ₹0 for ${[...new Set(unpricedItems)].join(', ')}. Please refresh catalog or contact Wholesale Desk.`,
      });
    }

    // Pre-save stock & MOQ validation using resolved products (including SKU/name-fallback matches)
    for (const [pid, reqInfo] of requestedBoxesByProduct.entries()) {
      const dbProd = resolvedProductById.get(pid)?.prod;
      if (!dbProd) continue;
      if (reqInfo.minMoq > 0 && reqInfo.boxes < reqInfo.minMoq) {
        return res.status(400).json({
          message: `Minimum order quantity for ${reqInfo.name} is ${reqInfo.minMoq} box${reqInfo.minMoq === 1 ? '' : 'es'}.`,
        });
      }
      const currentStock = readSafeStockBoxes(dbProd);
      const isAvailable = dbProd.inStock !== false && dbProd.inStock !== 0 && currentStock > 0;
      if (!isAvailable) {
        return res.status(400).json({
          message: `${reqInfo.name} is currently out of stock.`,
        });
      }
      if (reqInfo.boxes > currentStock) {
        return res.status(400).json({
          message: `Only ${currentStock} box${currentStock === 1 ? '' : 'es'} in stock for ${reqInfo.name}.`,
        });
      }
    }

    const finalSubTotal = Math.round(calculatedSubTotal * 100) / 100;
    const finalGstAmount = Math.round(calculatedGstAmount * 100) / 100;
    const isSelfPickup = /self-pickup|self pickup|in_person/i.test(String(deliveryMethod || ''));
    const finalDeliveryCharge = isSelfPickup ? 0 : Math.max(0, Math.round((parseFloat(deliveryCharge) || 0) * 100) / 100);
    // [C-02] Only admins may apply discounts; clamp safely to [0, finalSubTotal]
    const rawDiscount = parseFloat(discountAmount) || 0;
    const finalDiscount = isAdminActor ? Math.min(finalSubTotal, Math.max(0, round2(rawDiscount))) : 0;
    const finalGrandTotal = Math.max(
      0,
      Math.round((finalSubTotal + finalGstAmount + finalDeliveryCharge - finalDiscount) * 100) / 100
    );

    if (!(finalGrandTotal > 0)) {
      return res.status(400).json({
        message: 'Order total must be greater than ₹0.00.',
      });
    }

    // Look up ledger & user once for credit validation and default creditLimit
    let existingLedger = await findLedgerByMobileNormalized(cleanMobile);
    let linkedUser = req.user || null;
    if (!linkedUser && cleanMobile) {
      linkedUser = await User.findOne({
        $or: [{ phone: cleanMobile }, { phone: `+91${cleanMobile}` }, { phone: `91${cleanMobile}` }],
        role: { $nin: ['admin', 'superadmin'] },
      }).catch(() => null);
    }

    // [M-06] Enforce active billingHold and availableCredit on non-admin Credit orders
    const isCreditOrder = /credit/i.test(String(paymentMethod || ''));
    if (!isAdminActor && isCreditOrder) {
      const creditLimit = Math.max(
        0,
        Number(
          existingLedger?.creditLimit !== undefined && existingLedger?.creditLimit !== null
            ? existingLedger.creditLimit
            : (linkedUser?.creditLimit ?? 0)
        ) || 0
      );
      const creditDays = Number(existingLedger?.creditDays ?? linkedUser?.creditDays ?? 21) || 21;
      const outstanding = round2(Math.max(0, Number(existingLedger?.outstandingBalance ?? 0)));
      const { overdueCount } = getOverdueSummary(existingLedger?.invoices || [], creditDays);
      const isManualHold = Boolean(existingLedger?.isManualHold);
      const hasDuesOrOverdue = outstanding > 0 || overdueCount > 0;
      const isBillingHold = !hasDuesOrOverdue && !isManualHold
        ? false
        : Boolean(existingLedger?.isBillingHold || linkedUser?.billingHold || isManualHold);
      const holdReason = String(existingLedger?.holdReason || linkedUser?.billingHoldReason || '').trim();

      if (isBillingHold || overdueCount > 0) {
        return res.status(400).json({
          message: `Cannot place credit order: account is on billing hold${holdReason ? ` (${holdReason})` : ' due to overdue invoices'}. Please clear dues or choose UPI / COD.`,
        });
      }
      if (creditLimit <= 0) {
        return res.status(400).json({
          message: 'No active credit line is enabled for your account. Please select Online Payment or Cash on Delivery.',
        });
      }
      const availableCredit = round2(Math.max(0, creditLimit - outstanding));
      if (finalGrandTotal > availableCredit) {
        return res.status(400).json({
          message: `Order total (₹${finalGrandTotal.toFixed(2)}) exceeds available credit (₹${availableCredit.toFixed(2)}). Please clear dues or pay online.`,
        });
      }
    }

    // [C-01] Never trust client Paid / Partially Paid / paidAmount for non-admin orders
    const validPayStatuses = ['Pending', 'Pending Verification', 'In Clearing', 'Partially Paid', 'Paid', 'Bounced', 'Rejected'];
    let safePaymentStatus = 'Pending';
    let numericPaid = 0;
    if (isAdminActor) {
      safePaymentStatus = validPayStatuses.includes(paymentStatus) ? paymentStatus : 'Pending';
      const isClearedOrderPay = safePaymentStatus === 'Paid' || safePaymentStatus === 'Partially Paid';
      numericPaid = safePaymentStatus === 'Paid'
        ? finalGrandTotal
        : isClearedOrderPay
        ? Math.min(finalGrandTotal, Math.max(0, parseFloat(paidAmount) || 0))
        : 0;
    } else {
      const hasProofOrRef = Boolean(String(paymentRef || '').trim() || paymentProof?.proofUrl);
      if (paymentStatus === 'In Clearing' || (paymentMethod === 'Cheque' && hasProofOrRef)) {
        safePaymentStatus = 'In Clearing';
      } else if (paymentStatus === 'Pending Verification' || hasProofOrRef) {
        safePaymentStatus = 'Pending Verification';
      } else {
        safePaymentStatus = 'Pending';
      }
      numericPaid = 0;
    }

    // [C-03] Non-admins always get orderStatus = 'Booked' and server-generated orderNumber / trackingId
    const validOrderStatuses = ['Booked', 'Confirmed', 'Dispatched', 'Delivered', 'Cancelled'];
    const safeOrderStatus = isAdminActor && validOrderStatuses.includes(orderStatus) ? orderStatus : 'Booked';

    const generatedOrderNumber =
      isAdminActor && req.body.orderNumber && String(req.body.orderNumber).trim()
        ? String(req.body.orderNumber).trim()
        : `NP-ORD-${Date.now().toString().slice(-6)}-${crypto.randomInt(1000, 10000)}`;

    const generatedTrackingId =
      isAdminActor && req.body.trackingId && String(req.body.trackingId).trim()
        ? String(req.body.trackingId).trim()
        : await ensureUniqueTrackingId();

    // [C-06] Atomic box-based stock deduction BEFORE saving order (rolls back cleanly if any line fails)
    const stockDeduct = await deductOrderStockAtomically(requestedBoxesByProduct);
    if (!stockDeduct.ok) {
      return res.status(400).json({
        message: `Insufficient stock for ${stockDeduct.failedName}. Please refresh cart and try again.`,
      });
    }

    const order = new Order({
      orderNumber: generatedOrderNumber,
      trackingId: generatedTrackingId,
      user: req.user ? req.user._id : undefined,
      shopName: shopName.trim(),
      retailerMobile: cleanMobile,
      retailerEmail: retailerEmail ? retailerEmail.trim() : '',
      gstin: gstin ? gstin.trim().toUpperCase() : '',
      drugLicense: drugLicense ? drugLicense.trim().toUpperCase() : '',
      deliveryAddress: deliveryAddress ? deliveryAddress.trim() : '',
      city: city ? city.trim() : '',
      pincode: pincode ? pincode.toString().replace(/\D/g, '').slice(0, 6) : '',
      deliveryMethod: deliveryMethod || 'Cold-Chain Wholesale Dispatch',
      paymentMethod: paymentMethod || 'Credit Terms (21 Days)',
      paymentRef: paymentRef ? paymentRef.trim() : '',
      paidAmount: numericPaid,
      orderNotes: orderNotes ? orderNotes.trim() : '',
      destinationWhatsApp: destinationWhatsApp.trim(),
      items: processedItems,
      subTotal: finalSubTotal,
      gstAmount: finalGstAmount,
      deliveryCharge: finalDeliveryCharge,
      discountAmount: finalDiscount,
      grandTotal: finalGrandTotal,
      paymentStatus: safePaymentStatus,
      paymentProofUrl: paymentProof?.proofUrl ? String(paymentProof.proofUrl).trim() : '',
      orderStatus: safeOrderStatus,
    });

    let createdOrder;
    try {
      createdOrder = await order.save();
    } catch (saveErr) {
      await rollbackDeductedStock(stockDeduct.applied);
      throw saveErr;
    }

    // Automatically record this B2B order into the Chemist's live Ledger
    try {
      let ledger = existingLedger || (await findLedgerByMobileNormalized(cleanMobile));

      const invPaid = numericPaid;
      const invBalance = Math.max(0, Math.round((createdOrder.grandTotal - invPaid) * 100) / 100);
      const invStatus = invBalance === 0 ? 'Paid' : invPaid > 0 ? 'Partial' : 'Pending';

      const invoiceItem = {
        invoiceNumber: createdOrder.orderNumber,
        date: createdOrder.createdAt || new Date(),
        dueDate: new Date(Date.now() + 21 * 24 * 60 * 60 * 1000), // Standard 21 days credit terms
        amount: createdOrder.grandTotal,
        paidAmount: invPaid,
        balance: invBalance,
        status: invStatus,
      };

      const ledgerMethod = ['UPI', 'Card', 'NetBanking', 'NEFT', 'RTGS', 'Bank Transfer', 'Cheque', 'Cash'].includes(paymentMethod)
        ? paymentMethod
        : 'UPI';

      const submittedAmount = Math.min(
        createdOrder.grandTotal,
        Math.max(0, parseFloat(paymentProof?.submittedAmount) || (['Pending Verification', 'In Clearing'].includes(safePaymentStatus) ? createdOrder.grandTotal : invPaid))
      );

      let paymentEntry = null;
      if (invPaid > 0) {
        paymentEntry = {
          paymentId: paymentProof?.paymentId || `PMT-${Date.now().toString().slice(-6)}-${crypto.randomInt(100, 1000)}`,
          date: createdOrder.createdAt || new Date(),
          amount: invPaid,
          method: ledgerMethod,
          status: 'Cleared',
          appliedToInvoices: true,
          invoiceNumber: createdOrder.orderNumber,
          transactionRef: paymentRef || createdOrder.orderNumber,
          notes: `Checkout payment for ${createdOrder.orderNumber}`
        };
      } else if (['Pending Verification', 'In Clearing'].includes(safePaymentStatus) && submittedAmount > 0) {
        const genPayId = paymentProof?.paymentId || `PMT-${Date.now().toString().slice(-6)}-${crypto.randomInt(100, 1000)}`;
        paymentEntry = {
          _id: genPayId,
          paymentId: genPayId,
          date: createdOrder.createdAt || new Date(),
          amount: submittedAmount,
          method: ledgerMethod,
          status: safePaymentStatus,
          appliedToInvoices: false,
          invoiceNumber: createdOrder.orderNumber,
          transactionRef: paymentRef || '',
          bankName: paymentProof?.bankName || '',
          ifscCode: paymentProof?.ifscCode || '',
          chequeDate: paymentProof?.chequeDate ? new Date(paymentProof.chequeDate) : undefined,
          isPdc: Boolean(paymentProof?.isPdc),
          proofUrl: paymentProof?.proofUrl || '',
          submittedBy: 'retailer',
          notes: `Submitted at checkout for ${createdOrder.orderNumber} (Awaiting bank verification)`
        };
      }

      if (!ledger) {
        ledger = new Ledger({
          retailerMobile: cleanMobile,
          shopName: shopName.trim(),
          email: retailerEmail ? retailerEmail.trim() : '',
          gstin: gstin ? gstin.trim().toUpperCase() : '',
          totalBilled: createdOrder.grandTotal,
          totalPaid: invPaid,
          outstandingBalance: invBalance,
          creditLimit: Number(linkedUser?.creditLimit) || 0,
          invoices: [invoiceItem],
          payments: paymentEntry ? [paymentEntry] : []
        });
      } else {
        const exists = (ledger.invoices || []).some(inv => inv.invoiceNumber === createdOrder.orderNumber);
        if (!exists) {
          ledger.invoices.unshift(invoiceItem);
          ledger.totalBilled = Math.round(((ledger.totalBilled || 0) + createdOrder.grandTotal) * 100) / 100;
          ledger.totalPaid = Math.round(((ledger.totalPaid || 0) + invPaid) * 100) / 100;
          ledger.outstandingBalance = Math.round(((ledger.outstandingBalance || 0) + invBalance) * 100) / 100;
          if (paymentEntry) {
            ledger.payments.push(paymentEntry);
          }
          if (gstin && !ledger.gstin) ledger.gstin = gstin.trim().toUpperCase();
          if (retailerEmail && !ledger.email) ledger.email = retailerEmail.trim();
        }
      }
      await ledger.save();
    } catch (ledgerSyncErr) {
      console.warn('Notice: Order saved but automatic ledger invoice sync skipped:', ledgerSyncErr.message);
    }

    const whatsappMessage = generateWhatsAppOrderMessage(createdOrder);
    const whatsappUrl = buildWhatsAppUrl(destinationWhatsApp, whatsappMessage);

    logAuditEvent({
      req,
      user: req.user || {
        _id: createdOrder.user ? String(createdOrder.user) : '',
        name: createdOrder.shopName || 'Chemist Guest',
        email: createdOrder.retailerEmail || '',
        role: 'retailer',
      },
      action: 'ORDER_CREATED',
      category: 'ORDER',
      targetId: String(createdOrder._id),
      targetName: createdOrder.orderNumber,
      details: `Order placed by ${createdOrder.shopName} (${createdOrder.retailerMobile || 'N/A'}) • ${Array.isArray(createdOrder.items) ? createdOrder.items.length : 0} item(s) • ₹${Number(createdOrder.grandTotal || 0).toLocaleString('en-IN')}`,
    });

    res.status(201).json({
      success: true,
      order: createdOrder,
      emailStatus: { queued: true },
      whatsappMessage,
      whatsappUrl,
    });

    // Dispatch responsive order confirmation to chemist + new order alert in background
    const fallbackUserEmail = req.user?.email || '';
    setImmediate(async () => {
      try {
        let recipientEmail = createdOrder.retailerEmail || fallbackUserEmail || '';
        if (!recipientEmail && createdOrder.retailerMobile) {
          const linkedLedger = await Ledger.findOne({ retailerMobile: createdOrder.retailerMobile });
          recipientEmail = linkedLedger?.email || '';
        }
        const orderForEmail = { ...createdOrder, retailerEmail: recipientEmail };
        const { userMail, adminMail } = await buildOrderCreatedEmails(orderForEmail);
        await dispatchUserAndAdminEmails({ userMail, adminMail });
      } catch (mailErr) {
        console.warn('[Order] Background confirmation email notice:', mailErr.message);
      }
    });
  } catch (error) {
    console.error('Order creation error:', error);
    res.status(500).json({ message: 'Failed to create order', error: error.message });
  }
});

// Helper function for querying orders
const executeGetOrders = async (req, res) => {
  try {
    const {
      retailerMobile,
      orderStatus,
      paymentStatus,
      search,
      page = 1,
      limit = 20,
    } = req.query;

    const query = {};

    if (retailerMobile && retailerMobile.trim()) {
      const rawMobile = retailerMobile.trim();
      const cleanDigits = rawMobile.replace(/\D/g, '').replace(/^91/, '').slice(-10);
      query.$or = [
        { retailerMobile: rawMobile },
        { retailerMobile: cleanDigits }
      ];
    }

    if (orderStatus && orderStatus !== 'All') {
      query.orderStatus = orderStatus;
    }

    if (paymentStatus && paymentStatus !== 'All') {
      query.paymentStatus = paymentStatus;
    }

    if (search && search.trim()) {
      const escaped = escapeRegex(search.trim());
      const searchOr = [
        { orderNumber: { $regex: escaped, $options: 'i' } },
        { trackingId: { $regex: escaped, $options: 'i' } },
        { 'dispatchDetails.trackingId': { $regex: escaped, $options: 'i' } },
        { 'dispatchDetails.biltyNo': { $regex: escaped, $options: 'i' } },
        { 'dispatchDetails.courierName': { $regex: escaped, $options: 'i' } },
        { 'dispatchDetails.transportName': { $regex: escaped, $options: 'i' } },
        { 'dispatchDetails.personName': { $regex: escaped, $options: 'i' } },
        { shopName: { $regex: escaped, $options: 'i' } },
        { retailerMobile: { $regex: escaped, $options: 'i' } },
        { 'items.productName': { $regex: escaped, $options: 'i' } },
      ];
      if (query.$or) {
        query.$and = [{ $or: query.$or }, { $or: searchOr }];
        delete query.$or;
      } else {
        query.$or = searchOr;
      }
    }

    const skip = (parseInt(page, 10) - 1) * parseInt(limit, 10);
    const total = await Order.countDocuments(query);
    const orders = await Order.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit, 10))
      .populate('items.product', 'name brand company price imageUrl');

    res.json({
      success: true,
      orders,
      total,
      page: parseInt(page, 10),
      pages: Math.ceil(total / parseInt(limit, 10)),
    });
  } catch (error) {
    console.error('Get orders error:', error);
    res.status(500).json({ message: 'Server error fetching orders', error: error.message });
  }
};

// @desc    Get all orders (Admin with canManageOrders sees all, or retailer filters by their own mobile)
// @route   GET /api/orders
// @access  Optional Protect / Retailer or Admin
router.get('/', optionalProtect, async (req, res) => {
  const { retailerMobile } = req.query;

  // 1. If Admin / SuperAdmin
  if (req.user && (req.user.role === 'admin' || req.user.role === 'superadmin')) {
    if (!retailerMobile || !retailerMobile.trim()) {
      return checkPermission('canManageOrders')(req, res, async () => {
        return executeGetOrders(req, res);
      });
    }
    return executeGetOrders(req, res);
  }

  // 2. If logged-in Retailer / Chemist
  if (req.user) {
    const userPhone = (req.user.phone || '').replace(/\D/g, '').slice(-10);
    const requestedMobile = (retailerMobile || '').replace(/\D/g, '').slice(-10);

    if (requestedMobile && userPhone && requestedMobile !== userPhone) {
      return res.status(403).json({ success: false, message: 'You are not authorized to view orders for another store.' });
    }

    req.query.retailerMobile = userPhone || requestedMobile;
    return executeGetOrders(req, res);
  }

  // 3. Unauthenticated guest querying explicit 10-digit retailerMobile
  if (retailerMobile && retailerMobile.trim()) {
    const cleanDigits = retailerMobile.replace(/\D/g, '').slice(-10);
    if (cleanDigits.length === 10) {
      const reason = req.headers && req.headers.authorization ? 'invalid_or_expired_token' : 'missing_auth_header';
      console.warn(`[AuthAudit] GET /api/orders unauthenticated (reason=${reason})`);
      req.query.retailerMobile = cleanDigits;
      return executeGetOrders(req, res);
    }
  }

  return res.status(401).json({ success: false, message: 'Please log in to view wholesale orders.' });
});

// Helper to resolve an Order by MongoDB _id, orderNumber, or trackingId
const findOrderByIdOrNumber = async (idOrNumber, populateProducts = false) => {
  const key = (idOrNumber || '').toString().trim();
  if (!key) return null;
  const query = isValidObjectId(key)
    ? Order.findById(key)
    : Order.findOne({
        $or: [
          { orderNumber: key },
          { trackingId: key },
          { 'dispatchDetails.trackingId': key },
        ],
      });
  if (populateProducts) {
    query.populate('items.product', 'name brand company price mrp gstRate packing composition form scheme unitsPerBox minReorderQty imageUrl');
  }
  return await query;
};

// @desc    Get single order by ID or orderNumber
// @route   GET /api/orders/:id
// @access  Public / Optional Protect
router.get('/:id', optionalProtect, async (req, res) => {
  if (!req.user) {
    const reason = req.headers && req.headers.authorization ? 'invalid_or_expired_token' : 'missing_auth_header';
    console.warn(`[AuthAudit] GET /api/orders/:id unauthenticated (reason=${reason})`);
  }
  try {
    const order = await findOrderByIdOrNumber(req.params.id, true);

    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    const whatsappMessage = generateWhatsAppOrderMessage(order);
    const whatsappUrl = buildWhatsAppUrl(order.destinationWhatsApp, whatsappMessage);

    res.json({
      success: true,
      order,
      whatsappMessage,
      whatsappUrl,
    });
  } catch (error) {
    console.error('Get order by id error:', error);
    res.status(500).json({ message: 'Server error fetching order', error: error.message });
  }
});

// @desc    Cancel a Booked order (by owning retailer or admin)
// @route   PUT /api/orders/:id/cancel
// @access  Private (Logged-in Retailer owning order or Admin)
router.put('/:id/cancel', protect, async (req, res) => {
  try {
    const order = await findOrderByIdOrNumber(req.params.id, false);
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    const isAdmin = req.user.role === 'admin' || req.user.role === 'superadmin';
    const userPhone = (req.user.phone || '').replace(/\D/g, '').slice(-10);
    const ownsByUser = order.user && String(order.user) === String(req.user._id);
    const ownsByPhone = userPhone && cleanMobile10(order.retailerMobile) === userPhone;

    if (!isAdmin && !ownsByUser && !ownsByPhone) {
      return res.status(403).json({ message: 'You are not authorized to cancel this order' });
    }

    if (order.orderStatus !== 'Booked') {
      return res.status(400).json({
        message: `Cannot cancel order in "${order.orderStatus}" status. Only newly booked orders can be cancelled.`,
      });
    }

    const reasonText = String(
      req.body?.cancellationReason || req.body?.reason || req.body?.remark || ''
    ).trim();
    if (!reasonText) {
      return res.status(400).json({
        message: 'Please specify a cancellation reason before cancelling the order.',
      });
    }

    order.orderStatus = 'Cancelled';
    const prevPayStatus = String(order.paymentStatus || '').trim().toLowerCase();
    const paidAmtNow = Math.max(0, Number(order.paidAmount || 0));
    const isUnpaidOrPending =
      paidAmtNow === 0 &&
      !prevPayStatus.includes('paid') &&
      !prevPayStatus.includes('partial');
    if (isUnpaidOrPending) {
      order.paymentStatus = 'Cancelled';
    }
    order.cancelledBy = isAdmin ? 'Admin' : 'Chemist';
    order.cancelledByName =
      req.user?.name || req.user?.companyName || req.user?.email || (isAdmin ? 'Admin' : 'Chemist');
    order.cancelledAt = new Date().toISOString();
    order.cancellationReason = reasonText;
    const updatedOrder = await order.save();

    // [C-06] Restore box stock once when transitioning from Booked -> Cancelled
    try {
      await restoreOrderStock(updatedOrder.items);
    } catch (restoreErr) {
      console.warn('[Order Cancel] Stock restore skipped:', restoreErr.message);
    }

    // [H-05] Reverse unpaid ledger invoice balance using normalized 10-digit mobile lookup
    try {
      const ledger = await findLedgerByMobileNormalized(order.retailerMobile);
      if (ledger && Array.isArray(ledger.invoices)) {
        const inv = ledger.invoices.find((i) => i.invoiceNumber === order.orderNumber);
        if (inv) {
          const unpaidAmt = Math.max(0, Number(inv.balance || 0));
          const paidAmt = Math.max(0, Number(inv.paidAmount || 0));
          if (paidAmt === 0) {
            const origAmount = Math.max(0, Number(inv.amount || unpaidAmt));
            ledger.invoices = ledger.invoices.filter((i) => i.invoiceNumber !== order.orderNumber);
            ledger.totalBilled = Math.max(0, Math.round(((ledger.totalBilled || 0) - origAmount) * 100) / 100);
            ledger.outstandingBalance = Math.max(0, Math.round(((ledger.outstandingBalance || 0) - unpaidAmt) * 100) / 100);
          } else if (unpaidAmt > 0) {
            inv.balance = 0;
            inv.amount = paidAmt;
            inv.status = 'Paid';
            ledger.totalBilled = Math.max(0, Math.round(((ledger.totalBilled || 0) - unpaidAmt) * 100) / 100);
            ledger.outstandingBalance = Math.max(0, Math.round(((ledger.outstandingBalance || 0) - unpaidAmt) * 100) / 100);
          }
          await ledger.save();
        }
      }
    } catch (ledgerErr) {
      console.warn('Notice: Order cancelled but ledger reversal skipped:', ledgerErr.message);
    }

    // Send cancellation notification email to customer & admin
    try {
      let recipientEmail = updatedOrder.retailerEmail || req.user?.email || '';
      if (!recipientEmail && updatedOrder.user) {
        const linkedUser = await User.findById(updatedOrder.user);
        recipientEmail = linkedUser?.email || '';
      }
      if (!recipientEmail && updatedOrder.retailerMobile) {
        const linkedLedger = await Ledger.findOne({ retailerMobile: updatedOrder.retailerMobile });
        recipientEmail = linkedLedger?.email || '';
      }
      const { userMail, adminMail } = await buildOrderCancelledEmails({
        ...updatedOrder,
        retailerEmail: recipientEmail,
      });
      try {
        await dispatchUserAndAdminEmails({ userMail, adminMail });
      } catch (mailErr) {
        console.error('[Order Cancel] Email dispatch error:', mailErr.message);
      }
    } catch (cancelMailErr) {
      console.warn('[Order Cancel] Email dispatch notice:', cancelMailErr.message);
    }

    logAuditEvent({
      req,
      user: req.user,
      action: 'ORDER_CANCELLED',
      category: 'ORDER',
      targetId: String(updatedOrder._id),
      targetName: updatedOrder.orderNumber,
      details: `Cancelled order ${updatedOrder.orderNumber} (${updatedOrder.shopName}) • ₹${Number(updatedOrder.grandTotal || 0).toLocaleString('en-IN')}`,
    });

    res.json({
      success: true,
      message: 'Order cancelled successfully',
      order: updatedOrder,
    });
  } catch (error) {
    console.error('Cancel order error:', error);
    res.status(500).json({ message: 'Server error cancelling order', error: error.message });
  }
});

// @desc    Delete an unwanted/test order (Admin only)
// @route   DELETE /api/orders/:id
// @access  Private / Admin with canManageOrders
router.delete('/:id', protect, adminOnly, checkPermission('canManageOrders'), async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Order not found' });
    }
    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    // Clean up unpaid invoice from Ledger if present
    try {
      const ledger = await Ledger.findOne({ retailerMobile: order.retailerMobile });
      if (ledger && Array.isArray(ledger.invoices)) {
        const inv = ledger.invoices.find((i) => i.invoiceNumber === order.orderNumber);
        if (inv && Number(inv.paidAmount || 0) === 0) {
          const origAmount = Math.max(0, Number(inv.amount || 0));
          const unpaidAmt = Math.max(0, Number(inv.balance || 0));
          ledger.invoices = ledger.invoices.filter((i) => i.invoiceNumber !== order.orderNumber);
          ledger.totalBilled = Math.max(0, Math.round(((ledger.totalBilled || 0) - origAmount) * 100) / 100);
          ledger.outstandingBalance = Math.max(0, Math.round(((ledger.outstandingBalance || 0) - unpaidAmt) * 100) / 100);
          await ledger.save();
        }
      }
    } catch (ledgerErr) {
      console.warn('Notice: Order deleted but ledger cleanup skipped:', ledgerErr.message);
    }

    await Order.deleteOne({ _id: order._id });

    logAuditEvent({
      req,
      user: req.user,
      action: 'DELETE_ORDER',
      category: 'ORDER',
      targetId: String(order._id),
      targetName: order.orderNumber,
      details: `Deleted order ${order.orderNumber} (${order.shopName})`,
    });

    res.json({ success: true, message: `Order ${order.orderNumber} deleted successfully` });
  } catch (error) {
    console.error('Delete order error:', error);
    res.status(500).json({ message: 'Server error deleting order', error: error.message });
  }
});

// @desc    Generate or ensure a unique Tracking ID for an existing order
// @route   POST /api/orders/:id/generate-tracking
// @access  Private / Admin with canManageOrders
router.post('/:id/generate-tracking', protect, adminOnly, checkPermission('canManageOrders'), async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Order not found' });
    }

    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    const forceRegenerate = Boolean(req.body?.force);
    if (!order.trackingId || forceRegenerate) {
      order.trackingId = await ensureUniqueTrackingId();
      await order.save();

      logAuditEvent({
        req,
        action: 'UPDATE',
        category: 'ORDER',
        targetId: String(order._id),
        targetName: order.orderNumber,
        details: `Generated Tracking ID ${order.trackingId} for order ${order.orderNumber} (${order.shopName})`,
      });
    }

    res.json({
      success: true,
      trackingId: order.trackingId,
      order,
    });
  } catch (error) {
    console.error('Generate tracking ID error:', error);
    res.status(500).json({ message: 'Server error generating tracking ID', error: error.message });
  }
});

// @desc    Update order status (Booked, Confirmed, Dispatched, Delivered, Cancelled) & Dispatch Details
// @route   PUT /api/orders/:id/status
// @access  Private / Admin with canManageOrders
router.put('/:id/status', protect, adminOnly, checkPermission('canManageOrders'), async (req, res) => {
  try {
    const { orderStatus, paymentStatus, dispatchDetails } = req.body;

    const validStatuses = ['Booked', 'Confirmed', 'Dispatched', 'Delivered', 'Cancelled'];
    if (orderStatus && !validStatuses.includes(orderStatus)) {
      return res.status(400).json({
        message: `Invalid order status. Allowed values: ${validStatuses.join(', ')}`,
      });
    }

    if (!isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Order not found' });
    }

    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    const currentStatus = order.orderStatus || 'Booked';
    const ALLOWED_TRANSITIONS = {
      Booked: ['Booked', 'Confirmed', 'Cancelled'],
      Confirmed: ['Confirmed', 'Dispatched', 'Cancelled'],
      Dispatched: ['Dispatched', 'Delivered'],
      Delivered: ['Delivered'],
      Cancelled: ['Cancelled'],
    };

    if (orderStatus && orderStatus !== currentStatus) {
      const allowedNext = ALLOWED_TRANSITIONS[currentStatus] || ['Confirmed', 'Cancelled'];
      if (!allowedNext.includes(orderStatus)) {
        return res.status(400).json({
          message: `Cannot change order directly from "${currentStatus}" to "${orderStatus}". Follow: Booked → Confirmed → Dispatched → Delivered.`,
        });
      }

      if (orderStatus === 'Dispatched') {
        const payMethod = String(order.paymentMethod || '').toLowerCase();
        const isCreditOrCod = payMethod.includes('credit') || payMethod.includes('cash') || payMethod.includes('cod');
        const effectivePayStatus = paymentStatus || order.paymentStatus || 'Pending';
        if (!isCreditOrCod && effectivePayStatus !== 'Paid') {
          return res.status(400).json({
            message: 'Online payment (UPI/RTGS/NEFT) is still pending verification. Mark payment as Paid before dispatching.',
          });
        }
        if (!dispatchDetails && !order.dispatchDetails?.mode) {
          return res.status(400).json({
            message: 'Please complete Dispatch Details (In Person / Courier / Transport) before marking as Dispatched.',
          });
        }
      }
    }

    if (dispatchDetails) {
      const actorName = req.user?.name || req.user?.email || 'Admin';
      const normalized = await normalizeAndValidateDispatchDetails(
        dispatchDetails,
        order.trackingId,
        actorName
      );
      if (normalized.error) {
        return res.status(400).json({ message: normalized.error });
      }
      order.dispatchDetails = normalized.dispatchDetails;
      order.deliveryMethod = normalized.deliveryMethodLabel;
    }

    if (orderStatus) {
      if (orderStatus === 'Cancelled' && currentStatus !== 'Cancelled') {
        const reasonText = String(
          req.body?.cancellationReason || req.body?.reason || req.body?.remark || ''
        ).trim();
        if (!reasonText) {
          return res.status(400).json({
            message: 'Please specify a cancellation reason before cancelling the order.',
          });
        }
        order.orderStatus = 'Cancelled';
        order.cancelledBy = 'Admin';
        order.cancelledByName = req.user?.name || req.user?.email || 'Admin';
        order.cancelledAt = new Date().toISOString();
        order.cancellationReason = reasonText;
        try {
          await restoreOrderStock(order.items);
        } catch (restoreErr) {
          console.warn('[Admin Order Cancel] Stock restore skipped:', restoreErr.message);
        }
        try {
          const ledger = await findLedgerByMobileNormalized(order.retailerMobile);
          if (ledger && Array.isArray(ledger.invoices)) {
            const inv = ledger.invoices.find((i) => i.invoiceNumber === order.orderNumber);
            if (inv) {
              const unpaidAmt = Math.max(0, Number(inv.balance || 0));
              const paidAmt = Math.max(0, Number(inv.paidAmount || 0));
              if (paidAmt === 0) {
                const origAmount = Math.max(0, Number(inv.amount || unpaidAmt));
                ledger.invoices = ledger.invoices.filter((i) => i.invoiceNumber !== order.orderNumber);
                ledger.totalBilled = Math.max(0, Math.round(((ledger.totalBilled || 0) - origAmount) * 100) / 100);
                ledger.outstandingBalance = Math.max(0, Math.round(((ledger.outstandingBalance || 0) - unpaidAmt) * 100) / 100);
              } else if (unpaidAmt > 0) {
                inv.balance = 0;
                inv.amount = paidAmt;
                inv.status = 'Paid';
                ledger.totalBilled = Math.max(0, Math.round(((ledger.totalBilled || 0) - unpaidAmt) * 100) / 100);
                ledger.outstandingBalance = Math.max(0, Math.round(((ledger.outstandingBalance || 0) - unpaidAmt) * 100) / 100);
              }
              await ledger.save();
            }
          }
        } catch (ledgerErr) {
          console.warn('Notice: Admin status cancel ledger reversal skipped:', ledgerErr.message);
        }
      } else {
        order.orderStatus = orderStatus;
      }
    }

    // Ensure every dispatched/delivered order always has a Tracking ID
    if ((order.orderStatus === 'Dispatched' || order.orderStatus === 'Delivered') && !order.trackingId) {
      order.trackingId = await ensureUniqueTrackingId();
    }

    if (paymentStatus) {
      const validPaymentStatuses = ['Pending', 'Pending Verification', 'In Clearing', 'Partially Paid', 'Paid', 'Bounced', 'Rejected'];
      const normalizedPaymentStatus = validPaymentStatuses.find(
        (s) => s.toLowerCase() === String(paymentStatus).trim().toLowerCase()
      );
      if (!normalizedPaymentStatus) {
        return res.status(400).json({
          message: `Invalid payment status. Allowed values: ${validPaymentStatuses.join(', ')}`,
        });
      }
      order.paymentStatus = normalizedPaymentStatus;
      if (normalizedPaymentStatus === 'Paid') {
        const orderGrandTotal = round2(order.grandTotal || 0);
        if ((Number(order.paidAmount) || 0) < orderGrandTotal) {
          order.paidAmount = orderGrandTotal;
        }
      }
    }

    let updatedOrder = await order.save();

    // Sync matching ledger invoice, balances, and users.billingHold when marked Paid
    if (paymentStatus && String(updatedOrder.paymentStatus || '').toLowerCase() === 'paid') {
      try {
        const cleanMob = cleanMobile10(updatedOrder.retailerMobile);
        const ledger = cleanMob
          ? await Ledger.findOne({
              $or: [{ retailerMobile: updatedOrder.retailerMobile }, { retailerMobile: cleanMob }],
            })
          : null;
        if (ledger) {
          let ledgerDirty = false;
          const invoices = Array.isArray(ledger.invoices) ? ledger.invoices : [];
          const inv = invoices.find((i) => i.invoiceNumber === updatedOrder.orderNumber);
          if (inv) {
            const invAmount = round2(Number(inv.amount) || Number(updatedOrder.grandTotal) || 0);
            const prevInvPaid = round2(Number(inv.paidAmount) || 0);
            if (inv.status !== 'Paid' || Number(inv.balance || 0) > 0 || prevInvPaid < invAmount) {
              const sumClearedForInv = (Array.isArray(ledger.payments) ? ledger.payments : [])
                .filter((p) => (p.status || 'Cleared') === 'Cleared' && p.invoiceNumber === inv.invoiceNumber)
                .reduce((sum, p) => sum + Math.max(0, Number(p.amount) || 0), 0);
              const alreadyCountedPaid = Math.max(prevInvPaid, round2(sumClearedForInv));
              const paidDelta = Math.max(0, round2(invAmount - alreadyCountedPaid));

              inv.paidAmount = invAmount;
              inv.balance = 0;
              inv.status = 'Paid';
              ledger.invoices = invoices;
              ledger.totalPaid = round2((Number(ledger.totalPaid) || 0) + paidDelta);
              ledger.outstandingBalance = Math.max(
                0,
                round2(invoices.reduce((sum, i) => sum + Math.max(0, Number(i.balance) || 0), 0))
              );
              ledgerDirty = true;
            }
          }

          const hasOverdueOrUnpaid =
            (Number(ledger.outstandingBalance) || 0) > 0 ||
            hasOverdueInvoices(invoices, ledger.creditDays);
          if (!hasOverdueOrUnpaid && !ledger.isManualHold && (ledger.isBillingHold || ledger.holdReason)) {
            ledger.isBillingHold = false;
            ledger.holdReason = '';
            ledgerDirty = true;
          }
          if (ledgerDirty) {
            await ledger.save();
          }
          if (!hasOverdueOrUnpaid && !ledger.isManualHold) {
            await syncUserBillingHoldByMobile(updatedOrder.retailerMobile, false, '');
          }
        }
      } catch (paySyncErr) {
        console.warn('Notice: Admin Paid status ledger/hold sync skipped:', paySyncErr.message);
      }
    }

    // Send cancellation email when Admin transitions order to Cancelled
    if (orderStatus === 'Cancelled' && currentStatus !== 'Cancelled') {
      try {
        let recipientEmail = updatedOrder.retailerEmail || '';
        if (!recipientEmail && updatedOrder.user) {
          const linkedUser = await User.findById(updatedOrder.user);
          recipientEmail = linkedUser?.email || '';
        }
        if (!recipientEmail && updatedOrder.retailerMobile) {
          const linkedLedger = await Ledger.findOne({ retailerMobile: updatedOrder.retailerMobile });
          recipientEmail = linkedLedger?.email || '';
        }
        const { userMail, adminMail } = await buildOrderCancelledEmails({
          ...updatedOrder,
          retailerEmail: recipientEmail,
        });
        try {
          await dispatchUserAndAdminEmails({ userMail, adminMail });
        } catch (mailErr) {
          console.error('[Admin Order Cancel] Email dispatch error:', mailErr.message);
        }
      } catch (cancelMailErr) {
        console.warn('[Admin Order Cancel] Email dispatch notice:', cancelMailErr.message);
      }
    }

    // Send Tracking Number email strictly ONCE per order when dispatched / tracking assigned
    let trackingEmailStatus = { sent: false, alreadySent: Boolean(updatedOrder.trackingEmailSentFor) };
    const shouldSendTrackingOnce =
      (updatedOrder.orderStatus === 'Dispatched' || Boolean(dispatchDetails)) &&
      Boolean(updatedOrder.trackingId) &&
      !updatedOrder.trackingEmailSentFor;

    if (shouldSendTrackingOnce) {
      try {
        let recipientEmail = updatedOrder.retailerEmail || '';
        if (!recipientEmail && updatedOrder.user) {
          const linkedUser = await User.findById(updatedOrder.user);
          recipientEmail = linkedUser?.email || '';
        }
        if (!recipientEmail && updatedOrder.retailerMobile) {
          const linkedLedger = await Ledger.findOne({ retailerMobile: updatedOrder.retailerMobile });
          recipientEmail = linkedLedger?.email || '';
        }

        if (recipientEmail) {
          const trackingMail = await buildOrderDispatchTrackingEmail(updatedOrder);
          try {
            const mailRes = await dispatchEmail({
              to: recipientEmail,
              subject: trackingMail.subject,
              html: trackingMail.html,
              relayPayload: { type: 'order_dispatch_tracking', orderNumber: updatedOrder.orderNumber, trackingId: updatedOrder.trackingId },
            });
            if (mailRes?.success) {
              updatedOrder.trackingEmailSentFor = updatedOrder.trackingId;
              updatedOrder.trackingEmailSentAt = new Date().toISOString();
              updatedOrder = await updatedOrder.save();
              trackingEmailStatus = { sent: true, alreadySent: false, method: mailRes.method, to: recipientEmail };
            } else {
              trackingEmailStatus = { sent: false, alreadySent: false, error: mailRes?.error || 'Dispatch email failed' };
              console.error('[Order Dispatch] Email failed:', mailRes?.error);
            }
          } catch (mailErr) {
            console.error('[Order Dispatch] Email dispatch error:', mailErr.message);
            trackingEmailStatus = { sent: false, alreadySent: false, error: mailErr.message };
          }
        }
      } catch (trackMailErr) {
        console.warn('[Order Dispatch] Tracking email notice:', trackMailErr.message);
        trackingEmailStatus = { sent: false, alreadySent: false, error: trackMailErr.message };
      }
    }

    const dispatchSummary = updatedOrder.dispatchDetails?.mode
      ? ` via ${updatedOrder.dispatchDetails.mode} (${updatedOrder.trackingId || 'no-track'})`
      : '';

    logAuditEvent({
      req,
      action: 'STATUS_CHANGE',
      category: 'ORDER',
      targetId: String(updatedOrder._id),
      targetName: updatedOrder.orderNumber,
      details: `Updated order status for ${updatedOrder.orderNumber} (${updatedOrder.shopName}) to ${updatedOrder.orderStatus}${dispatchSummary}${paymentStatus ? `, Payment: ${updatedOrder.paymentStatus}` : ''}`,
    });

    // FCM push notification for order / dispatch status updates (both user ID and retailerMobile)
    let pushResult = { sent: 0, failed: 0, skipped: true, reason: 'no-status-change' };
    if (orderStatus || dispatchDetails || paymentStatus) {
      const dd = updatedOrder.dispatchDetails || {};
      const orderNum = updatedOrder.orderNumber || '';
      const statusNow = updatedOrder.orderStatus || '';
      let pushTitle = `Order #${orderNum} • ${statusNow}`;
      let pushBody = `Your wholesale order #${orderNum} is now ${statusNow}.`;

      if (statusNow === 'Dispatched' || Boolean(dispatchDetails)) {
        pushTitle = `Order Dispatched • #${orderNum}`;
        if (dd.mode === 'transport') {
          const lr = dd.biltyNo || dd.lrNumber || '';
          pushBody = `Via ${dd.transportName || 'Transport'}${lr ? ` • LR/Bilty: ${lr}` : ''}. Tap to track.`;
        } else if (dd.mode === 'courier') {
          const trk = dd.trackingId || updatedOrder.trackingId || '';
          pushBody = `Via ${dd.courierName || 'Courier'}${trk ? ` • Tracking: ${trk}` : ''}. Tap to track.`;
        } else if (dd.mode === 'in_person') {
          pushBody = `Handed over to ${dd.personName || 'delivery staff'}. Tap for details.`;
        } else if (updatedOrder.trackingId) {
          pushBody = `Tracking ID: ${updatedOrder.trackingId}. Tap to view dispatch details.`;
        }
      } else if (statusNow === 'Delivered') {
        pushTitle = `Order Delivered • #${orderNum}`;
        pushBody = `Your order #${orderNum} has been marked Delivered. Tap to view tax invoice.`;
      } else if (statusNow === 'Confirmed') {
        pushTitle = `Order Confirmed • #${orderNum}`;
        pushBody = `Order #${orderNum} is confirmed at Rajkot Hub and preparing for dispatch.`;
      } else if (statusNow === 'Cancelled') {
        pushTitle = `Order Cancelled • #${orderNum}`;
        pushBody = updatedOrder.cancellationReason
          ? `Order cancelled: ${updatedOrder.cancellationReason}`
          : `Order #${orderNum} has been cancelled.`;
      } else if (paymentStatus && !orderStatus && !dispatchDetails) {
        pushTitle = `Payment ${updatedOrder.paymentStatus} • #${orderNum}`;
        pushBody = `Payment status for order #${orderNum} updated to ${updatedOrder.paymentStatus}.`;
      }

      const pushTargets = [updatedOrder.user, updatedOrder.retailerMobile].filter(Boolean);
      try {
        const rawPush = await Promise.race([
          sendPushToUser(pushTargets, {
            title: pushTitle,
            body: pushBody,
            channelId: 'orders',
            data: {
              screen: 'order',
              orderId: String(updatedOrder._id),
              orderNumber: String(orderNum),
            },
          }),
          new Promise((resolve) =>
            setTimeout(() => resolve({ sent: 0, failed: 0, skipped: true, reason: 'push-timeout' }), 4000)
          ),
        ]);
        pushResult = {
          sent: Number(rawPush?.sent || 0),
          failed: Number(rawPush?.failed || 0),
          skipped: Boolean(rawPush?.skipped),
          reason: rawPush?.reason || null,
        };
      } catch (pushErr) {
        pushResult = { sent: 0, failed: 0, skipped: false, reason: pushErr?.message || 'push-error' };
      }
    }

    res.json({
      success: true,
      message: 'Order status updated successfully',
      trackingEmailStatus,
      pushResult,
      order: updatedOrder,
    });
  } catch (error) {
    console.error('Update order status error:', error);
    res.status(500).json({ message: 'Server error updating order status', error: error.message });
  }
});

// @desc    Mark an order's GST invoice as generated by Admin so customer can view/download PDF or CSV
// @route   PUT /api/orders/:id/generate-invoice
// @access  Private/Admin
router.put('/:id/generate-invoice', protect, adminOnly, async (req, res) => {
  try {
    const order = await findOrderByIdOrNumber(req.params.id, false);
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }
    order.invoiceGenerated = true;
    order.invoiceGeneratedAt = order.invoiceGeneratedAt || new Date().toISOString();
    order.invoiceGeneratedBy = req.user?.name || req.user?.email || 'Admin';
    const updatedOrder = await order.save();
    res.json({
      success: true,
      message: 'Invoice generated and published to customer portal',
      order: updatedOrder,
    });
  } catch (error) {
    console.error('Generate invoice error:', error);
    res.status(500).json({ message: 'Server error generating invoice', error: error.message });
  }
});

// @desc    Send formatted WhatsApp message via optional Meta Cloud API or return structured deep link
// @route   POST /api/orders/:id/send-whatsapp
// @access  Private/Admin
router.post('/:id/send-whatsapp', protect, adminOnly, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Order not found' });
    }
    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    const rawPhone = req.body?.phone || order.retailerMobile || '9316566894';
    const cleanPhone = String(rawPhone).replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
    const targetTen = cleanPhone.length > 10 ? cleanPhone.slice(-10) : cleanPhone;
    const messageText = String(req.body?.message || '').trim() || generateWhatsAppOrderMessage(order);
    const whatsappUrl = buildWhatsAppUrl(targetTen, messageText);

    const cloudToken = process.env.WHATSAPP_ACCESS_TOKEN || process.env.WHATSAPP_TOKEN;
    const cloudPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID || process.env.WHATSAPP_PHONE_ID;

    if (cloudToken && cloudPhoneId && targetTen.length === 10) {
      try {
        const metaRes = await fetch(`https://graph.facebook.com/v20.0/${cloudPhoneId}/messages`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cloudToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: `91${targetTen}`,
            type: 'text',
            text: { preview_url: true, body: messageText },
          }),
        });
        const metaData = await metaRes.json().catch(() => ({}));
        if (metaRes.ok) {
          return res.json({
            success: true,
            cloudSent: true,
            messageId: metaData?.messages?.[0]?.id || '',
            whatsappUrl,
            message: messageText,
          });
        }
      } catch (cloudErr) {
        console.warn('WhatsApp Cloud API fallback to deep link:', cloudErr.message);
      }
    }

    return res.json({
      success: true,
      cloudSent: false,
      whatsappUrl,
      message: messageText,
    });
  } catch (error) {
    console.error('Send WhatsApp route error:', error);
    res.status(500).json({ message: 'Failed to prepare WhatsApp message', error: error.message });
  }
});

module.exports = router;
