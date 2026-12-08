/**
 * Shared product field & wholesale pricing sanitizer.
 * Ensures dirty spreadsheet strings ('NULL', 'undefined', '#N/A') are cleaned
 * and wholesale PTR price is derived from MRP (70% of MRP) when PTR is missing/0.
 */

const DIRTY_VALUES = new Set(['null', 'undefined', 'none', '#n/a', 'nil', '']);

function cleanStringField(val, fallback = '') {
  if (val === undefined || val === null) return fallback;
  const s = String(val).trim();
  return DIRTY_VALUES.has(s.toLowerCase()) ? fallback : s;
}

function roundCurrency(value) {
  return Math.round(value * 100) / 100;
}

function isNiyanshManufacturer(manufacturer) {
  if (!manufacturer || typeof manufacturer !== 'string') return false;
  return /niyansh/i.test(manufacturer.trim());
}

function parseGstValue(val) {
  if (val === undefined || val === null || val === '') return null;
  const num = Number(val);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

function sanitizeProduct(product, options = {}) {
  if (!product || typeof product !== 'object') return product;
  const { preserveRawPrice = false } = options;

  const rawPrice = Number(product.price);
  const rawMrp = Number(product.mrp);

  const effectiveMrp = rawMrp > 0
    ? roundCurrency(rawMrp)
    : (rawPrice > 0 ? roundCurrency(rawPrice) : 0);

  const effectivePrice = preserveRawPrice
    ? (rawPrice > 0 ? roundCurrency(rawPrice) : 0)
    : (rawPrice > 0
      ? roundCurrency(rawPrice)
      : (effectiveMrp > 0 ? roundCurrency(effectiveMrp * 0.70) : 0));

  const fallbackCompany = cleanStringField(product.brand, 'Daxia Healthcare');
  const resolvedSalesGst = parseGstValue(product.salesGst) ?? parseGstValue(product.gstRate) ?? 12;
  const resolvedPurchaseGst = parseGstValue(product.purchaseGst) ?? resolvedSalesGst;
  const rawStock = (product.stockQuantity !== undefined && product.stockQuantity !== null && product.stockQuantity !== '')
    ? Number(product.stockQuantity)
    : 100;
  const resolvedUnitsPerBox = Number(product.unitsPerBox) > 0 ? Number(product.unitsPerBox) : 10;
  const resolvedMinReorder = Number(product.minReorderQty) > 0 ? Number(product.minReorderQty) : 1;

  return {
    ...product,
    category: cleanStringField(product.category, 'Pharma Products'),
    company: cleanStringField(product.company, fallbackCompany),
    brand: cleanStringField(product.brand, fallbackCompany),
    composition: cleanStringField(product.composition, ''),
    form: cleanStringField(product.form, 'Tablet'),
    packing: cleanStringField(product.packing, '10 x 10 Tablets'),
    hsnCode: cleanStringField(product.hsnCode, ''),
    price: effectivePrice,
    mrp: effectiveMrp,
    salesGst: resolvedSalesGst,
    gstRate: resolvedSalesGst,
    purchaseGst: resolvedPurchaseGst,
    stockQuantity: Number.isFinite(rawStock) ? rawStock : 100,
    unitsPerBox: resolvedUnitsPerBox,
    minReorderQty: resolvedMinReorder,
    featured: product.featured === true || product.featured === 1,
    isOurProduct: product.isOurProduct === true || product.isOurProduct === 1,
    inStock: product.inStock !== false && product.inStock !== 0,
    isActive: product.isActive !== false && product.isActive !== 0,
  };
}

module.exports = {
  cleanStringField,
  isNiyanshManufacturer,
  sanitizeProduct,
};
