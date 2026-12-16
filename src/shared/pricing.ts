/**
 * Shared pharmaceutical text cleanup and wholesale PTR/MRP pricing helpers.
 * Adapted from Niyansh Pharma web frontend.
 */

export interface ProductVariant {
  label?: string;
  strength?: string;
  dosageForm?: string;
  packSize?: string;
  verified?: boolean;
  linkedProductId?: string;
  linkedSku?: string;
}

export interface ProductCustomField {
  key: string;
  label?: string;
  value?: string | number | boolean;
}

export interface ProductLike {
  _id?: string;
  name?: string;
  company?: string;
  brand?: string;
  category?: string;
  subCategory?: string;
  form?: string;
  composition?: string;
  packing?: string;
  sku?: string;
  hsnCode?: string;
  imageUrl?: string;
  images?: string[];
  price?: number | string | null;
  ptr?: number | string | null;
  ptrVisible?: boolean;
  mrp?: number | string;
  gstRate?: number | string;
  salesGst?: number | string;
  minReorderQty?: number | string;
  unitsPerBox?: number | string;
  description?: string;
  scheme?: string | null;
  inStock?: boolean;
  stockQuantity?: number;
  featured?: boolean;
  strength?: string;
  manufacturer?: string;
  prescriptionRequired?: boolean;
  scheduleCategory?: string;
  therapeuticCategory?: string;
  qualitySpecs?: string;
  verificationStatus?: string;
  uses?: string[];
  keyFeatures?: string[];
  variants?: ProductVariant[];
  storageInstructions?: string;
  packagingInfo?: string;
  warnings?: string[];
  customFields?: ProductCustomField[];
}

const DIRTY_TEXT_VALUES = new Set(['null', 'undefined', 'none', '#n/a', 'nil', 'na', '']);

export function cleanPharmaText(val: unknown, fallback = ''): string {
  if (val === undefined || val === null) return fallback;
  const s = String(val).trim();
  return DIRTY_TEXT_VALUES.has(s.toLowerCase()) ? fallback : s;
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Resolve effective Retail MRP (falls back to PTR if MRP is missing).
 */
export function getEffectiveMrp(product?: ProductLike | null): number {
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
export function getEffectivePtr(product?: ProductLike | null): number {
  if (!product || typeof product !== 'object') return 0;
  const rawPtr = Number(product.price ?? product.ptr);
  if (Number.isFinite(rawPtr) && rawPtr > 0) return roundCurrency(rawPtr);
  const mrp = Number(product.mrp);
  if (Number.isFinite(mrp) && mrp > 0) return roundCurrency(mrp * 0.7);
  return 0;
}

/**
 * Resolve chemist retail margin percentage (0..99). Returns 0 if unpriced or no margin.
 */
export function getMarginPercent(product?: ProductLike | null): number {
  const mrp = getEffectiveMrp(product);
  const ptr = getEffectivePtr(product);
  if (mrp <= 0 || ptr <= 0 || mrp <= ptr) return 0;
  return Math.round(((mrp - ptr) / mrp) * 100);
}
