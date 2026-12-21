const User = require('../models/User');

const round2 = (val) => Math.round((Number(val) || 0) * 100) / 100;

const cleanMobile10 = (num) => {
  if (!num) return '';
  return num.toString().replace(/\D/g, '').replace(/^(?:91|0)(?=\d{10}$)/, '').slice(-10);
};

/**
 * Matches ledgerRoutes.js serializeLedger overdue definition.
 */
const getOverdueSummary = (invoices = [], creditDays = 21) => {
  const days = Number(creditDays) || 21;
  const now = Date.now();
  const overdueInvoices = (Array.isArray(invoices) ? invoices : []).filter((inv) => {
    const bal = Number(inv?.balance || 0);
    if (bal <= 0) return false;
    if (inv?.status === 'Overdue') return true;
    if (inv?.dueDate && new Date(inv.dueDate).getTime() < now) return true;
    if (inv?.date) {
      const ageDays = (now - new Date(inv.date).getTime()) / 86400000;
      if (ageDays > days) return true;
    }
    return false;
  });
  return {
    overdueCount: overdueInvoices.length,
    overdueAmount: round2(overdueInvoices.reduce((sum, inv) => sum + Number(inv?.balance || 0), 0)),
  };
};

const hasOverdueInvoices = (invoices = [], creditDays = 21) =>
  getOverdueSummary(invoices, creditDays).overdueCount > 0;

/**
 * Mirrors ledger billing hold state onto matching non-admin rows in the MySQL users table,
 * normalizing phone numbers to their last 10 digits.
 */
const syncUserBillingHoldByMobile = async (mobile, nextHold, reason = '') => {
  const clean10 = cleanMobile10(mobile);
  if (clean10.length !== 10) return { updated: 0, matchedIds: [] };

  const spacedRegex = clean10.split('').join('[^0-9]*');
  const candidates = await User.find({
    $or: [
      { phone: clean10 },
      { phone: `+91${clean10}` },
      { phone: `91${clean10}` },
      { phone: `0${clean10}` },
      { phone: { $regex: spacedRegex } },
    ],
  });

  const holdFlag = Boolean(nextHold);
  const holdReasonText = holdFlag ? String(reason || 'Placed on hold by Accounts Desk') : '';
  const matchedIds = [];

  for (const u of candidates || []) {
    const role = String(u?.role || '').toLowerCase();
    if (role === 'admin' || role === 'superadmin') continue;
    if (cleanMobile10(u?.phone) !== clean10) continue;

    await User.findByIdAndUpdate(u._id, {
      billingHold: holdFlag ? 1 : 0,
      billingHoldReason: holdReasonText,
    });
    matchedIds.push(String(u._id));
  }

  return { updated: matchedIds.length, matchedIds };
};

module.exports = {
  round2,
  cleanMobile10,
  getOverdueSummary,
  hasOverdueInvoices,
  syncUserBillingHoldByMobile,
};
