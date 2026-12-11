/**
 * Shared pharmaceutical text cleanup and wholesale PTR/MRP pricing helpers.
 */

const DIRTY_TEXT_VALUES = new Set(['null', 'undefined', 'none', '#n/a', 'nil', 'na', '']);

export function cleanPharmaText(val, fallback = '') {
  if (val === undefined || val === null) return fallback;
  const s = String(val).trim();
  return DIRTY_TEXT_VALUES.has(s.toLowerCase()) ? fallback : s;
}

function roundCurrency(value) {
  return Math.round(value * 100) / 100;
}

/**
 * Resolve effective Retail MRP (falls back to PTR if MRP is missing).
 */
export function getEffectiveMrp(product) {
  if (!product || typeof product !== 'object') return 0;
  const mrp = Number(product.mrp);
  if (Number.isFinite(mrp) && mrp > 0) return roundCurrency(mrp);
  const ptr = Number(product.price ?? product.ptr);
  if (Number.isFinite(ptr) && ptr > 0) return roundCurrency(ptr);
  return 0;
}

/**
 * Resolve effective Wholesale PTR price.
 * When DB PTR is 0/missing and MRP > 0, derives wholesale PTR at standard 30% trade margin (70% of MRP).
 */
export function getEffectivePtr(product) {
  if (!product || typeof product !== 'object') return 0;
  const rawPtr = Number(product.price ?? product.ptr);
  if (Number.isFinite(rawPtr) && rawPtr > 0) return roundCurrency(rawPtr);
  const mrp = Number(product.mrp);
  if (Number.isFinite(mrp) && mrp > 0) return roundCurrency(mrp * 0.70);
  return 0;
}

/**
 * Resolve chemist retail margin percentage (0..99). Returns 0 if unpriced or no margin.
 */
export function getMarginPercent(product) {
  const mrp = getEffectiveMrp(product);
  const ptr = getEffectivePtr(product);
  if (mrp <= 0 || ptr <= 0 || mrp <= ptr) return 0;
  return Math.round(((mrp - ptr) / mrp) * 100);
}

/**
 * Determine whether the current user is allowed to view PTR for this product.
 */
export function canViewPtr(user, product) {
  if (!user) return false;
  if (user.role === 'admin' || user.role === 'superadmin') return true;
  if (product && product.ptrVisible === false) return false;
  if (user.hidePtr === true || user.hidePtr === 1 || user.hidePtr === '1' || user.hidePtr === 'true') {
    return false;
  }

  const hiddenList = Array.isArray(user.hiddenPtrCompanies) ? user.hiddenPtrCompanies : [];
  if (hiddenList.length > 0 && product && typeof product === 'object') {
    const hiddenSet = new Set(hiddenList.map((c) => String(c || '').trim().toLowerCase()).filter(Boolean));
    const candidates = [product.company, product.brand, product.companyId, product.manufacturer]
      .map((v) => String(v || '').trim().toLowerCase())
      .filter(Boolean);
    if (candidates.some((c) => hiddenSet.has(c))) {
      return false;
    }
  }
  return true;
}

/**
 * Resolve cart/checkout/invoice pricing for a product line based on user PTR access.
 * - PTR visible: PTR + GST
 * - PTR hidden: MRP (GST-inclusive: Taxable + GST = totalUnits * MRP)
 */
export function getBillingLinePricing(user, product, totalUnits = 1) {
  const units = Math.max(1, Number(totalUnits) || 1);
  const gstRate = product && (product.salesGst !== undefined || product.gstRate !== undefined)
    ? (Number(product.salesGst ?? product.gstRate) >= 0 ? Number(product.salesGst ?? product.gstRate) : 12)
    : 12;
  const mrp = getEffectiveMrp(product);
  const ptr = getEffectivePtr(product);
  const showPtr = canViewPtr(user, product);

  if (showPtr) {
    const unitPrice = roundCurrency(ptr);
    const lineSubtotal = roundCurrency(units * unitPrice);
    const lineGst = roundCurrency((lineSubtotal * gstRate) / 100);
    const lineTotal = roundCurrency(lineSubtotal + lineGst);
    return {
      pricingMode: 'ptr',
      rateLabel: 'PTR',
      ptrVisible: true,
      mrp,
      unitPrice,
      gstRate,
      lineSubtotal,
      lineGst,
      lineTotal,
    };
  }

  const grossTotal = roundCurrency(units * mrp);
  const lineSubtotal = roundCurrency(grossTotal / (1 + gstRate / 100));
  const lineGst = roundCurrency(grossTotal - lineSubtotal);
  const unitPrice = roundCurrency(lineSubtotal / units);
  return {
    pricingMode: 'mrp',
    rateLabel: 'MRP',
    ptrVisible: false,
    mrp,
    unitPrice,
    gstRate,
    lineSubtotal,
    lineGst,
    lineTotal: grossTotal,
  };
}
