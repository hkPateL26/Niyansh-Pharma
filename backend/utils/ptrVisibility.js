const { sanitizeProduct } = require('./productSanitizer');

const roundCurrency = (val) => Math.round((Number(val) || 0) * 100) / 100;

function normalizeHiddenPtrCompanies(raw) {
  if (!raw) return [];
  let list = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) list = parsed;
      } catch (_) {
        list = trimmed.split(',');
      }
    } else {
      list = trimmed.split(',');
    }
  }
  const seen = new Set();
  const result = [];
  for (const item of list) {
    const clean = String(item || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(clean);
    }
  }
  return result;
}

function isHidePtrEnabled(user) {
  if (!user) return true;
  return user.hidePtr === true || user.hidePtr === 1 || user.hidePtr === '1' || user.hidePtr === 'true';
}

function canUserViewPtrForProduct(user, product) {
  if (!user) return false;
  if (user.role === 'admin' || user.role === 'superadmin') return true;
  if (isHidePtrEnabled(user)) return false;

  const hiddenCompanies = normalizeHiddenPtrCompanies(user.hiddenPtrCompanies);
  if (hiddenCompanies.length === 0 || !product) return true;

  const hiddenSet = new Set(hiddenCompanies.map((c) => c.toLowerCase()));
  const candidates = [
    product.company,
    product.brand,
    product.companyId,
    product.manufacturer,
  ]
    .map((v) => String(v || '').trim().toLowerCase())
    .filter(Boolean);

  return !candidates.some((c) => hiddenSet.has(c));
}

function applyPtrVisibilityToProduct(product, user) {
  if (!product || typeof product !== 'object') return product;
  const isAdmin = Boolean(user && (user.role === 'admin' || user.role === 'superadmin'));
  const isVerifiedChemist = Boolean(
    user && (isAdmin || user.isApproved === true || user.isApproved === 1 || user.status === 'approved')
  );
  const sanitizedProduct = { ...product };
  if (!isVerifiedChemist) {
    // Hide exact box counts from unauthenticated / unverified visitors; authenticated chemists see real stock caps
    delete sanitizedProduct.stockQuantity;
  }

  const ptrVisible = canUserViewPtrForProduct(user, sanitizedProduct);
  if (ptrVisible) {
    return {
      ...sanitizedProduct,
      ptrVisible: true,
    };
  }
  return {
    ...sanitizedProduct,
    price: null,
    ptr: null,
    ptrVisible: false,
  };
}

function computeOrderLinePricing(rawProduct, user, boxes, unitsPerBox, totalUnits, fallbackItem = {}) {
  const sanitized = rawProduct ? sanitizeProduct(rawProduct) : null;
  const productForCheck = sanitized || {
    company: fallbackItem.company || '',
    brand: fallbackItem.brand || '',
    companyId: fallbackItem.companyId || '',
    manufacturer: fallbackItem.manufacturer || '',
  };

  const ptrVisible = canUserViewPtrForProduct(user, productForCheck);
  const gstRate = sanitized
    ? (Number(sanitized.salesGst ?? sanitized.gstRate) >= 0 ? Number(sanitized.salesGst ?? sanitized.gstRate) : 12)
    : (fallbackItem.gstRate !== undefined ? Number(fallbackItem.gstRate) : 12);

  const effectiveMrp = sanitized
    ? (Number(sanitized.mrp) > 0 ? Number(sanitized.mrp) : 0)
    : (Number(fallbackItem.mrp) > 0 ? Number(fallbackItem.mrp) : 0);

  const rawSanitizedPrice = sanitized ? Number(sanitized.price) : 0;
  const rawSanitizedPtr = sanitized ? Number(sanitized.ptr) : 0;
  const rawFallbackPrice = Number(fallbackItem.unitPrice ?? fallbackItem.ptr ?? fallbackItem.price);
  const effectivePtr = sanitized
    ? (rawSanitizedPrice > 0 ? rawSanitizedPrice : (rawSanitizedPtr > 0 ? rawSanitizedPtr : 0))
    : (rawFallbackPrice > 0 ? rawFallbackPrice : 0);

  if (ptrVisible) {
    const unitPrice = roundCurrency(effectivePtr);
    const itemTotal = roundCurrency(totalUnits * unitPrice);
    const itemGst = roundCurrency((itemTotal * gstRate) / 100);
    return {
      pricingMode: 'ptr',
      ptrVisible: true,
      mrp: roundCurrency(effectiveMrp),
      unitPrice,
      gstRate,
      itemTotal,
      itemGst,
    };
  }

  // PTR hidden: Bill at MRP (GST-inclusive: Taxable + GST = MRP * totalUnits)
  const mrp = roundCurrency(effectiveMrp);
  const grossTotal = roundCurrency(totalUnits * mrp);
  const itemTotal = roundCurrency(grossTotal / (1 + gstRate / 100));
  const itemGst = roundCurrency(grossTotal - itemTotal);
  const unitPrice = totalUnits > 0
    ? roundCurrency(itemTotal / totalUnits)
    : roundCurrency(mrp / (1 + gstRate / 100));

  return {
    pricingMode: 'mrp',
    ptrVisible: false,
    mrp,
    unitPrice,
    gstRate,
    itemTotal,
    itemGst,
  };
}

module.exports = {
  normalizeHiddenPtrCompanies,
  isHidePtrEnabled,
  canUserViewPtrForProduct,
  applyPtrVisibilityToProduct,
  computeOrderLinePricing,
};
