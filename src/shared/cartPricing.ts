import { getIntlLocale } from './formatters';
import { cleanPharmaText, getEffectiveMrp, getEffectivePtr, ProductLike } from './pricing';

export const FREE_DELIVERY_THRESHOLD = 10000;

export interface CartItemInput {
  product: ProductLike;
  quantity: number;
  isBoxMode?: boolean;
  unitsPerBox?: number;
}

export interface CartLineItem {
  product?: string;
  productObj: ProductLike;
  productName: string;
  company: string;
  form: string;
  composition: string;
  packing: string;
  sku: string;
  hsnCode: string;
  imageUrl: string;
  isBoxMode: boolean;
  unitsPerBox: number;
  boxes: number;
  totalUnits: number;
  unitPrice: number;
  mrp: number;
  gstRate: number;
  lineSubtotal: number;
  lineGst: number;
  lineTotal: number;
  scheme: string;
  bonusUnits: number;
  bonusValue: number;
  minReorderQty: number;
}

export interface CartSummary {
  taxableSubtotal: number;
  totalGstAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  discountAmount: number;
  grandTotal: number;
  totalMrp: number;
  savings: number;
  totalQty: number;
  totalItems: number;
  totalBonusUnits: number;
  totalSchemeSavings: number;
  freeDeliveryUnlocked: boolean;
  remainingForFreeDelivery: number;
  freeDeliveryProgress: number;
  moqWarnings: Array<{ productId?: string; name?: string; current: number; required: number }>;
  lineItems: CartLineItem[];
}

function formatINR(value: number, language = 'en'): string {
  const num = Number(value) || 0;
  return `₹${num.toLocaleString(getIntlLocale(language), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function parseSchemeBonus(qty: number, schemeStr?: string | null) {
  if (!qty || !schemeStr) return { bonusQty: 0, buyReq: 0, freeAward: 0 };
  const match = String(schemeStr).match(/(\d+)\s*\+\s*(\d+)/i);
  if (!match) return { bonusQty: 0, buyReq: 0, freeAward: 0 };
  const buyReq = parseInt(match[1], 10);
  const freeAward = parseInt(match[2], 10);
  if (buyReq > 0 && qty >= buyReq) {
    const multiples = Math.floor(qty / buyReq);
    return { bonusQty: multiples * freeAward, buyReq, freeAward };
  }
  return { bonusQty: 0, buyReq, freeAward };
}

function round2(val: unknown): number {
  return Math.round((Number(val) || 0) * 100) / 100;
}

export function computeCartSummary(
  cartItems: CartItemInput[] = [],
  user: unknown = null,
  rawDiscountAmount = 0
): CartSummary {
  let subtotal = 0;
  let totalGst = 0;
  let totalMrp = 0;
  let totalQty = 0;
  let totalBonusUnits = 0;
  let totalSchemeSavings = 0;
  const moqWarnings: Array<{ productId?: string; name?: string; current: number; required: number }> = [];

  const lineItems: CartLineItem[] = (Array.isArray(cartItems) ? cartItems : []).map((item) => {
    const p: ProductLike = item?.product || {};
    const qty = Math.max(1, Number(item?.quantity) || 1);
    const unitsPerBox = item?.isBoxMode
      ? Math.max(1, Number(item?.unitsPerBox || p.unitsPerBox) || 10)
      : 1;
    const totalUnits = qty * unitsPerBox;
    const effectivePtr = getEffectivePtr(p);
    const mrp = getEffectiveMrp(p);
    const isMrpMode = !user || p.ptrVisible === false;
    const gstRate = p.gstRate !== undefined && !Number.isNaN(Number(p.gstRate)) ? Number(p.gstRate) : 12;

    let unitPrice = 0;
    let lineSub = 0;
    let lineGst = 0;
    let lineTot = 0;

    if (isMrpMode) {
      // Mirror backend ptrVisibility.js: MRP is GST-inclusive (Taxable + GST = MRP * totalUnits)
      const grossTotal = round2(mrp * totalUnits);
      lineSub = round2(grossTotal / (1 + gstRate / 100));
      lineGst = round2(grossTotal - lineSub);
      lineTot = grossTotal;
      unitPrice = totalUnits > 0 ? round2(lineSub / totalUnits) : round2(mrp / (1 + gstRate / 100));
    } else {
      unitPrice = effectivePtr;
      lineSub = round2(unitPrice * totalUnits);
      lineGst = round2((lineSub * gstRate) / 100);
      lineTot = round2(lineSub + lineGst);
    }

    const scheme = cleanPharmaText(p.scheme, '');
    const { bonusQty } = parseSchemeBonus(qty, scheme);
    const bonusUnits = bonusQty * unitsPerBox;
    const bonusValue = round2(bonusUnits * (isMrpMode ? unitPrice : effectivePtr));

    const minMoq = Math.max(1, Number(p.minReorderQty) || 1);
    if (qty < minMoq) {
      moqWarnings.push({
        productId: p._id,
        name: p.name,
        current: qty,
        required: minMoq,
      });
    }

    subtotal += lineSub;
    totalGst += lineGst;
    totalMrp += mrp * totalUnits;
    totalQty += qty;
    totalBonusUnits += bonusUnits;
    totalSchemeSavings += bonusValue;

    return {
      product: p._id,
      productObj: p,
      productName: p.name || 'Pharma Product',
      company: cleanPharmaText(p.company || p.brand, 'Niyansh Pharma'),
      form: cleanPharmaText(p.form, 'Tablet'),
      composition: cleanPharmaText(p.composition, ''),
      packing: cleanPharmaText(p.packing, 'Standard Pack'),
      sku: cleanPharmaText(p.sku, ''),
      hsnCode: cleanPharmaText(p.hsnCode, '3004'),
      imageUrl: p.imageUrl || '',
      isBoxMode: Boolean(item?.isBoxMode),
      unitsPerBox,
      boxes: qty,
      totalUnits,
      unitPrice,
      mrp,
      gstRate,
      lineSubtotal: lineSub,
      lineGst,
      lineTotal: lineTot,
      scheme,
      bonusUnits,
      bonusValue,
      minReorderQty: minMoq,
    };
  });

  const taxableSubtotal = round2(subtotal);
  const totalGstAmount = round2(totalGst);
  const cgstAmount = round2(totalGstAmount / 2);
  const sgstAmount = round2(totalGstAmount - cgstAmount);
  const discountAmount = Math.max(0, Math.min(taxableSubtotal, round2(rawDiscountAmount)));
  const grandTotal = Math.max(0, round2(taxableSubtotal + totalGstAmount - discountAmount));
  const savings = Math.max(0, round2(totalMrp - taxableSubtotal));
  const freeDeliveryUnlocked = taxableSubtotal >= FREE_DELIVERY_THRESHOLD;
  const remainingForFreeDelivery = Math.max(0, round2(FREE_DELIVERY_THRESHOLD - taxableSubtotal));
  const freeDeliveryProgress = Math.min(100, Math.round((taxableSubtotal / FREE_DELIVERY_THRESHOLD) * 100));

  return {
    taxableSubtotal,
    totalGstAmount,
    cgstAmount,
    sgstAmount,
    discountAmount,
    grandTotal,
    totalMrp: round2(totalMrp),
    savings,
    totalQty,
    totalItems: lineItems.length,
    totalBonusUnits,
    totalSchemeSavings: round2(totalSchemeSavings),
    freeDeliveryUnlocked,
    remainingForFreeDelivery,
    freeDeliveryProgress,
    moqWarnings,
    lineItems,
  };
}

export function buildWhatsAppCartMessage(
  summary: CartSummary,
  { storeName, phone, orderNumber }: { storeName?: string; phone?: string; orderNumber?: string } = {}
): string {
  const items = summary?.lineItems || [];
  const lines = items
    .map((it, idx) => {
      const bonusStr = it.bonusUnits > 0 ? ` • 🎁 *+${it.bonusUnits} Free*` : '';
      return `${idx + 1}. *${it.productName}* _(${it.company || 'Niyansh Pharma'})_\n   ▸ Qty: ${it.boxes} Box • PTR: ${formatINR(it.unitPrice)}${bonusStr}\n   ▸ Line Total: *${formatINR(it.lineSubtotal)}*`;
    })
    .join('\n');

  const header = orderNumber
    ? `📦 *NIYANSH PHARMA • ORDER #${orderNumber}*`
    : `🛒 *NIYANSH PHARMA • WHOLESALE ORDER ENQUIRY*`;

  const bonusLine =
    summary?.totalBonusUnits > 0
      ? `\n• 🎁 Scheme Bonus Value: +${summary.totalBonusUnits} Free Units (~${formatINR(summary.totalSchemeSavings)})`
      : '';

  return [
    header,
    `> Prepared for *${storeName || 'Chemist Store'}*`,
    '',
    `🏪 *Store:* ${storeName || 'Chemist Store'}`,
    `📱 *Mobile:* ${phone || 'N/A'}`,
    '',
    `*ORDER ITEMS (${items.length})*`,
    lines,
    '',
    '*BILLING ESTIMATE*',
    `• Taxable Subtotal: ${formatINR(summary?.taxableSubtotal || 0)}`,
    `• Estimated GST: ${formatINR(summary?.totalGstAmount || 0)}${bonusLine}`,
    `💰 *Grand Total: ${formatINR(summary?.grandTotal || 0)}*`,
    '',
    '📞 *Wholesale Support:* +91 93165 66894',
    '_Niyansh Pharma • Rajkot Wholesale Hub_',
  ].join('\n');
}
