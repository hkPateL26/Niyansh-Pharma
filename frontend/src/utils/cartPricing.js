import { cleanPharmaText, getEffectiveMrp, getEffectivePtr, getBillingLinePricing } from './pricing.js';
import { formatWhatsAppINR } from './whatsappTemplates.js';

export const FREE_DELIVERY_THRESHOLD = 10000;

export function parseSchemeBonus(qty, schemeStr) {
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

function round2(val) {
  return Math.round((Number(val) || 0) * 100) / 100;
}

export function computeCartSummary(cartItems = [], user = null) {
  let subtotal = 0;
  let totalGst = 0;
  let totalMrp = 0;
  let totalQty = 0;
  let totalBonusUnits = 0;
  let totalSchemeSavings = 0;
  const moqWarnings = [];

  const lineItems = (Array.isArray(cartItems) ? cartItems : []).map((item) => {
    const p = item?.product || {};
    const qty = Math.max(1, Number(item?.quantity) || 1);
    const unitsPerBox = item?.isBoxMode ? Math.max(1, Number(item?.unitsPerBox || p.unitsPerBox) || 10) : 1;
    const totalUnits = qty * unitsPerBox;
    const billing = getBillingLinePricing(user, p, totalUnits);
    const effectivePtr = getEffectivePtr(p);
    const mrp = billing.mrp;
    const unitPrice = billing.unitPrice;
    const gstRate = billing.gstRate;
    const lineSub = billing.lineSubtotal;
    const lineGst = billing.lineGst;
    const lineTot = billing.lineTotal;

    const scheme = cleanPharmaText(p.scheme, '');
    const { bonusQty } = parseSchemeBonus(qty, scheme);
    const bonusUnits = bonusQty * unitsPerBox;
    const bonusValue = round2(bonusUnits * (billing.ptrVisible ? effectivePtr : mrp));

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
      hsnCode: cleanPharmaText(p.hsnCode, '3004'),
      imageUrl: p.imageUrl || '',
      isBoxMode: Boolean(item?.isBoxMode),
      unitsPerBox,
      boxes: qty,
      totalUnits,
      unitPrice,
      mrp,
      pricingMode: billing.pricingMode,
      ptrVisible: billing.ptrVisible,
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
  const grandTotal = round2(taxableSubtotal + totalGstAmount);
  const savings = Math.max(0, round2(totalMrp - taxableSubtotal));
  const freeDeliveryUnlocked = taxableSubtotal >= FREE_DELIVERY_THRESHOLD;
  const remainingForFreeDelivery = Math.max(0, round2(FREE_DELIVERY_THRESHOLD - taxableSubtotal));
  const freeDeliveryProgress = Math.min(100, Math.round((taxableSubtotal / FREE_DELIVERY_THRESHOLD) * 100));

  return {
    taxableSubtotal,
    totalGstAmount,
    cgstAmount,
    sgstAmount,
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

export function buildWhatsAppCartMessage(summary, { storeName, phone, orderNumber } = {}) {
  const items = summary?.lineItems || [];
  const lines = items
    .map((it, idx) => {
      const bonusStr = it.bonusUnits > 0 ? ` • 🎁 *+${it.bonusUnits} Free*` : '';
      const rateTag = it.pricingMode === 'mrp' ? `MRP: ${formatWhatsAppINR(it.mrp)}` : `PTR: ${formatWhatsAppINR(it.unitPrice)}`;
      return `${idx + 1}. *${it.productName}* _(${it.company || 'Niyansh Pharma'})_\n   ▸ Qty: ${it.boxes} Box • ${rateTag}${bonusStr}\n   ▸ Line Total: *${formatWhatsAppINR(it.lineSubtotal)}*`;
    })
    .join('\n');

  const header = orderNumber
    ? `📦 *NIYANSH PHARMA • ORDER #${orderNumber}*`
    : `🛒 *NIYANSH PHARMA • WHOLESALE ORDER ENQUIRY*`;

  const bonusLine =
    summary?.totalBonusUnits > 0
      ? `\n• 🎁 Scheme Bonus Value: +${summary.totalBonusUnits} Free Units (~${formatWhatsAppINR(summary.totalSchemeSavings)})`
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
    `• Taxable Subtotal: ${formatWhatsAppINR(summary?.taxableSubtotal || 0)}`,
    `• Estimated GST: ${formatWhatsAppINR(summary?.totalGstAmount || 0)}${bonusLine}`,
    `💰 *Grand Total: ${formatWhatsAppINR(summary?.grandTotal || 0)}*`,
    '',
    '📞 *Wholesale Support:* +91 93165 66894',
    '_Niyansh Pharma • Rajkot Wholesale Hub_',
  ].join('\n');
}
