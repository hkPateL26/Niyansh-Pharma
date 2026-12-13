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

/**
 * Classifies Indian pharmaceutical / OTC / FMCG GST slab (0%, 5%, 12%, 18%)
 * ONLY when a legacy MySQL product has no explicit salesGst / gstRate stored.
 */
function inferDefaultPharmaGst(product) {
  const name = String(product?.name || '').toUpperCase();
  const cat = String(product?.category || '').toUpperCase();
  const form = String(product?.form || '').toUpperCase();
  const company = String(product?.company || product?.brand || '').toUpperCase();

  // 0% Exempt: Sanitary napkins/pads, contraceptives
  if (
    /\b(SANITARY|NAPKIN|PANTY\s*LINER|CONDOM|NIRODH|HERMAID|STAYFREE|WHISPER|SOFY|CAREFREE)\b/.test(name) ||
    cat.includes('SANITARY') ||
    form.includes('SANITARY')
  ) {
    return 0;
  }

  // 5% Essential / Diagnostic: ORS, vaccines, insulin vials, serums, test kits
  if (
    /\b(ORS|ELECTRAL|WOLYTE|REHYDRAT|VACCINE|ANTI[- ]?RABIES|RABIPUR|TETANUS|TT\s+INJ|IMMUNOGLOBULIN|PREGNANCY\s*TEST|PREGA\s*NEWS|PREGACHECK|GLUCOMETER\s*STRIP|TEST\s*STRIP|BLOOD\s*BAG|HEPARIN|ALBUMIN|GLARGINE|ASPART|LISPRO)\b/.test(name) ||
    (/\bINSULIN\b/.test(name) && !/SYRIN/.test(name))
  ) {
    return 5;
  }

  // 18% Consumer / Cosmeceuticals / Devices / Baby Care / Fragrance / Nutrition
  if (
    form === 'SOAP' ||
    /\b(SOAP|SHAMPOO|FACE\s*WASH|FACEWASH|BODY\s*WASH|BODYWASH|CLEANSER|SCRUB|MOISTURIZ|SUNSCREEN|SUNBLOCK|SPF\b|DEO\b|DEODORANT|PERFUME|FRAGRANCE|COLOGNE|ROLL\s*ON|AIRVEL|AIR\s*FRESHNER|AIR\s*FRESHENER|ROOM\s*SPRAY|SANITIZER|HAND\s*WASH|HANDWASH|TOOTHPASTE|MOUTHWASH|TALC|PRICKLY\s*HEAT|CONDITIONER|HAIR\s*SERUM|LIP\s*BALM|VAPORIZER|STEAMER|NEBULIZER|BP\s*MONITOR|OXIMETER|THERMOMETER|GLUCOMETER|WEIGHING|HEATING\s*PAD|MASSAGER|DIAPER|PAMPERS|HUGGIES|MAMY\s*POKO|WIPES|PROTEIN|PROTINEX|ENSURE|PEDIASURE|SIMILAC|LACTOGEN|DEXOLAC|NAN\s*PRO|GLUCON[- ]?D|ENERGY\s*DRINK)\b/.test(name) ||
    /COSMACIA/.test(company)
  ) {
    if (
      !/\b(TAB|TABLET|CAP|CAPSULE|INJ|INJECTION|IV\s+INFUSION)\b/.test(name) ||
      /\b(SOAP|WASH|VAPORIZER|STEAMER|NEBULIZER|OXIMETER|DIAPER|AIRVEL|DEO)\b/.test(name)
    ) {
      return 18;
    }
  }

  return 12;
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
  const resolvedSalesGst = parseGstValue(product.salesGst) ?? parseGstValue(product.gstRate) ?? inferDefaultPharmaGst(product);
  const resolvedPurchaseGst = parseGstValue(product.purchaseGst) ?? resolvedSalesGst;
  const rawStock = (product.stockQuantity !== undefined && product.stockQuantity !== null && product.stockQuantity !== '')
    ? Number(product.stockQuantity)
    : 100;
  const resolvedStock = Number.isFinite(rawStock) ? Math.max(0, rawStock) : 100;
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
    stockQuantity: resolvedStock,
    unitsPerBox: resolvedUnitsPerBox,
    minReorderQty: resolvedMinReorder,
    featured: product.featured === true || product.featured === 1,
    isOurProduct: product.isOurProduct === true || product.isOurProduct === 1,
    inStock: resolvedStock > 0 && product.inStock !== false && product.inStock !== 0,
    isActive: product.isActive !== false && product.isActive !== 0,
    prescriptionRequired: product.prescriptionRequired === true || product.prescriptionRequired === 1,
    strength: cleanStringField(product.strength, ''),
    therapeuticCategory: cleanStringField(product.therapeuticCategory, ''),
    packagingInfo: cleanStringField(product.packagingInfo, ''),
    storageInstructions: cleanStringField(product.storageInstructions, ''),
    scheduleCategory: cleanStringField(product.scheduleCategory, ''),
    seoTitle: cleanStringField(product.seoTitle, ''),
    seoDescription: cleanStringField(product.seoDescription, ''),
    extractedOcrText: typeof product.extractedOcrText === 'string' ? product.extractedOcrText : '',
    uses: Array.isArray(product.uses) ? product.uses : [],
    keyFeatures: Array.isArray(product.keyFeatures) ? product.keyFeatures : [],
    variants: Array.isArray(product.variants) ? product.variants : [],
    warnings: Array.isArray(product.warnings) ? product.warnings : [],
    imageHashes: Array.isArray(product.imageHashes) ? product.imageHashes : [],
    aiVerification:
      product.aiVerification && typeof product.aiVerification === 'object' && !Array.isArray(product.aiVerification)
        ? product.aiVerification
        : null,
  };
}

module.exports = {
  cleanStringField,
  isNiyanshManufacturer,
  sanitizeProduct,
};
