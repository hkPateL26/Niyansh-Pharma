/**
 * Unified, mobile & desktop friendly WhatsApp Business Templates for Niyansh Pharma.
 * Avoids heavy Unicode box-drawing dashes that render as broken underscores on Windows/Android,
 * using native WhatsApp formatting (*bold*, _italic_, `monospace`, > blockquote, clean bullets).
 */

import { getIntlLocale } from './formatters';

export function formatWhatsAppINR(value, language = 'en') {
  const num = Number(value) || 0;
  return `₹${num.toLocaleString(getIntlLocale(language), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function cleanWhatsAppPhone(phone, fallback = '9316566894') {
  const digits = String(phone || '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
  const ten = digits.length > 10 ? digits.slice(-10) : digits;
  return `91${ten.length === 10 ? ten : fallback}`;
}

export function buildWhatsAppSendUrl(phone, message, fallback = '9316566894') {
  const target = cleanWhatsAppPhone(phone, fallback);
  return `https://api.whatsapp.com/send?phone=${target}&text=${encodeURIComponent(message || '')}`;
}

function formatShortDate(dateInput, language = 'en') {
  const locale = getIntlLocale(language);
  if (!dateInput) {
    return new Date().toLocaleDateString(locale, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }
  const match = String(dateInput).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const dt = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    return dt.toLocaleDateString(locale, { day: '2-digit', month: 'short', year: 'numeric' });
  }
  const dt = new Date(dateInput);
  if (Number.isNaN(dt.getTime())) return String(dateInput);
  return dt.toLocaleDateString(locale, { day: '2-digit', month: 'short', year: 'numeric' });
}

export const WHATSAPP_TEMPLATE_PRESETS = [
  { id: 'auto', label: 'Smart Status Update', icon: '⚡' },
  { id: 'confirmed', label: 'Order Confirmed', icon: '✅' },
  { id: 'dispatched', label: 'Dispatch & Tracking', icon: '🚚' },
  { id: 'payment', label: 'Payment Reminder', icon: '💳' },
  { id: 'delivered', label: 'Delivered Notice', icon: '🎉' },
];

/**
 * Builds a clean, executive B2B Order / Dispatch WhatsApp message.
 */
export function buildOrderWhatsAppMessage(
  order = {},
  {
    preset = 'auto',
    includeItems = true,
    includeGstBreakup = true,
    includeTrackLink = true,
    customNote = '',
    originUrl = '',
  } = {}
) {
  const status = order.orderStatus || 'Confirmed';
  const resolvedPreset =
    preset === 'auto'
      ? status === 'Dispatched'
        ? 'dispatched'
        : status === 'Delivered'
        ? 'delivered'
        : status === 'Cancelled'
        ? 'cancelled'
        : 'confirmed'
      : preset;

  const headerMap = {
    confirmed: '✅ *NIYANSH PHARMA • ORDER CONFIRMED*',
    dispatched: '🚚 *NIYANSH PHARMA • ORDER DISPATCHED*',
    delivered: '🎉 *NIYANSH PHARMA • ORDER DELIVERED*',
    payment: '💳 *NIYANSH PHARMA • PAYMENT & ORDER SUMMARY*',
    cancelled: '❌ *NIYANSH PHARMA • ORDER CANCELLED*',
  };

  const titleLine = headerMap[resolvedPreset] || '🏥 *NIYANSH PHARMA • B2B ORDER UPDATE*';
  const dateStr = formatShortDate(order.createdAt);
  const trackingCode = order.trackingId || order.dispatchDetails?.trackingId || '';

  const lines = [
    titleLine,
    `> Wholesale Desk Update for *${order.shopName || 'Valued Chemist'}*`,
    '',
    `📄 *Order No:* \`${order.orderNumber || 'N/A'}\``,
    ...(trackingCode ? [`🔖 *Track ID:* \`${trackingCode}\``] : []),
    `📅 *Order Date:* ${dateStr}`,
    `📦 *Order Status:* *${status}*`,
    `💳 *Payment Status:* *${order.paymentStatus || 'Pending'}*`,
  ];

  // Optional 3-mode dispatch telemetry block
  const dd = order.dispatchDetails || {};
  if (dd.mode || order.deliveryMethod) {
    lines.push('', '*TRUCK / DISPATCH DETAILS*');
    if (dd.mode === 'in_person') {
      lines.push('▸ Mode: *In Person / Counter Delivery*');
      if (dd.personName) lines.push(`▸ Delivery By: *${dd.personName}*`);
      if (dd.contact) lines.push(`▸ Contact: +91 ${dd.contact}`);
      if (dd.dispatchDate) lines.push(`▸ Dispatch Date: ${formatShortDate(dd.dispatchDate)}`);
    } else if (dd.mode === 'courier') {
      lines.push('▸ Mode: *Express Courier*');
      if (dd.courierName) lines.push(`▸ Courier Partner: *${dd.courierName}*`);
      if (dd.trackingId) lines.push(`▸ AWB / Tracking: \`${dd.trackingId}\``);
      if (dd.dispatchDate) lines.push(`▸ Dispatch Date: ${formatShortDate(dd.dispatchDate)}`);
    } else if (dd.mode === 'transport') {
      lines.push('▸ Mode: *Road Transport / Lorry*');
      if (dd.transportName) lines.push(`▸ Transport: *${dd.transportName}*`);
      if (dd.biltyNo) lines.push(`▸ Bilty / LR No: \`${dd.biltyNo}\``);
      if (dd.dispatchDate) lines.push(`▸ Dispatch Date: ${formatShortDate(dd.dispatchDate)}`);
    } else if (order.deliveryMethod) {
      lines.push(`▸ Delivery Method: ${order.deliveryMethod}`);
    }
  }

  // Items block with packing, PTR, units, bonus free qty & Indian-formatted total
  const items = Array.isArray(order.items) ? order.items : [];
  if (includeItems && items.length > 0) {
    lines.push('', `*ORDERED FORMULATIONS (${items.length})*`);
    items.forEach((item, idx) => {
      const companyStr = item.company ? ` _(${item.company})_` : '';
      const boxes = Number(item.boxes || item.quantity) || 1;
      const units = Number(item.totalUnits) || boxes * (Number(item.unitsPerBox) || 10);
      const ptrStr = item.unitPrice ? ` • PTR: ${formatWhatsAppINR(item.unitPrice)}` : '';
      const bonusStr = Number(item.bonusUnits) > 0 ? ` • 🎁 *+${item.bonusUnits} Free*` : '';
      const totalStr = formatWhatsAppINR(item.itemTotal || 0);
      lines.push(
        `${idx + 1}. *${item.productName}*${companyStr}\n   ▸ Qty: ${boxes} Box (${units} U)${ptrStr}${bonusStr}\n   ▸ Line Total: *${totalStr}*`
      );
    });
  }

  // Billing Summary
  lines.push('', '*BILLING SUMMARY*');
  if (includeGstBreakup && (order.subTotal || order.gstAmount)) {
    lines.push(`• Taxable Value: ${formatWhatsAppINR(order.subTotal || 0)}`);
    lines.push(`• GST Tax: ${formatWhatsAppINR(order.gstAmount || 0)}`);
    if (Number(order.discountAmount) > 0) {
      lines.push(`• Scheme / Trade Discount: -${formatWhatsAppINR(order.discountAmount)}`);
    }
  }
  lines.push(`💰 *Grand Total: ${formatWhatsAppINR(order.grandTotal || 0)}*`);

  if (resolvedPreset === 'payment' && order.paymentStatus !== 'Paid') {
    const cleanAmt = Math.max(0, Number(order.grandTotal) || 0).toFixed(2);
    lines.push(
      '',
      '*INSTANT SETTLEMENT (0% FEE)*',
      '• UPI ID: `9909923130@kotak`',
      `• UPI Quick Pay: upi://pay?pa=9909923130@kotak&pn=NIYANSH%20PHARMA&am=${cleanAmt}&cu=INR&tn=${encodeURIComponent(order.orderNumber || 'B2BOrder')}`
    );
  }

  if (customNote && customNote.trim()) {
    lines.push('', `📝 *Note:* ${customNote.trim()}`);
  }

  const baseHost =
    (originUrl || (typeof window !== 'undefined' && window.location?.origin) || 'https://niyanshpharma.com').replace(
      /\/+$/,
      ''
    );

  if (includeTrackLink && order.orderNumber) {
    lines.push('', `🔗 *Track Order & Invoice:* ${baseHost}/order-confirmation/${encodeURIComponent(order.orderNumber)}`);
  }

  const closingNoteMap = {
    confirmed: 'Your wholesale consignment is packed and queued for fast dispatch.',
    dispatched: 'Your wholesale consignment has been dispatched! Share any query below.',
    delivered: 'Consignment delivered! Thank you for partnering with Niyansh Pharma.',
    payment:
      order.paymentStatus === 'Paid'
        ? 'Payment received and settled! Thank you for choosing Niyansh Pharma.'
        : 'Kindly settle the due amount and share UTR / screenshot for instant ledger clearance.',
    cancelled: 'This wholesale order was marked cancelled. Contact our desk for re-booking.',
  };

  lines.push(
    '',
    closingNoteMap[resolvedPreset] || 'Thank you for your wholesale business with Niyansh Pharma.',
    '📞 *Wholesale Support:* +91 93165 66894',
    '_Niyansh Pharma • WHO-GMP Wholesale Distributor, Rajkot_'
  );

  return lines.join('\n');
}

/**
 * Clean formatted Statement of Account WhatsApp template.
 */
export function buildLedgerStatementWhatsAppMessage(ledger = {}) {
  const statementDate = formatShortDate(new Date());
  const outstanding = Number(ledger.outstandingBalance) || 0;
  const creditLimit = Number(ledger.creditLimit) || 100000;
  const availableCredit = Math.max(0, creditLimit - outstanding);
  const upiLink = `upi://pay?pa=9909923130@kotak&pn=NIYANSH%20PHARMA&am=${outstanding.toFixed(2)}&cu=INR&tn=Ledger%20Settlement`;

  const overdueInvoices = (ledger.invoices || []).filter((inv) => inv.balance > 0 && inv.status === 'Overdue');
  const overdueBlock =
    overdueInvoices.length > 0
      ? [
          '',
          `⚠️ *OVERDUE ALERT:* ${overdueInvoices.length} overdue invoice(s) totaling *${formatWhatsAppINR(
            overdueInvoices.reduce((s, i) => s + (Number(i.balance) || 0), 0)
          )}*. Kindly settle at the earliest.`,
        ]
      : [];

  return [
    '📊 *NIYANSH PHARMA • STATEMENT OF ACCOUNT*',
    `> B2B Chemist Ledger — *${ledger.shopName || 'Retail Partner'}*`,
    '',
    `🏪 *Pharmacy:* ${ledger.shopName || 'N/A'}`,
    `📱 *Mobile:* ${ledger.retailerMobile || 'N/A'}`,
    ...(ledger.gstin ? [`🪪 *GSTIN:* \`${ledger.gstin}\``] : []),
    `📅 *Statement Date:* ${statementDate}`,
    '',
    '*ACCOUNT SUMMARY*',
    `• Total Billed: ${formatWhatsAppINR(ledger.totalBilled || 0)}`,
    `• Total Settled: ${formatWhatsAppINR(ledger.totalPaid || 0)}`,
    `• *Current Outstanding: ${formatWhatsAppINR(outstanding)}*`,
    `• Credit Limit: ${formatWhatsAppINR(creditLimit)}`,
    `• Available Credit: *${formatWhatsAppINR(availableCredit)}*`,
    ...overdueBlock,
    '',
    '*INSTANT UPI PAYMENT (0% CHARGE)*',
    '• UPI ID: `9909923130@kotak`',
    `• Pay Link: ${upiLink}`,
    '',
    '📞 *Accounts Desk:* +91 93165 66894',
    '_Niyansh Pharma Wholesale Distribution, Rajkot_',
  ].join('\n');
}

/**
 * Clean formatted B2B Re-Order WhatsApp message (Retailer Dashboard).
 */
export function buildReorderWhatsAppMessage(order = {}, fallbackShop = '', fallbackMobile = '') {
  const items = Array.isArray(order.items) ? order.items : [];
  const itemLines = items.map((it, idx) => {
    const company = it.company ? ` _(${it.company})_` : '';
    const boxes = Number(it.boxes || it.quantity) || 1;
    return `${idx + 1}. *${it.productName}*${company} — *${boxes} Box*`;
  });

  return [
    '🔁 *NIYANSH PHARMA • REPEAT WHOLESALE ORDER*',
    `> Re-order from *${order.shopName || fallbackShop || 'Partner Pharmacy'}*`,
    '',
    `🏪 *Pharmacy:* ${order.shopName || fallbackShop || 'Chemist Store'}`,
    `📱 *Mobile:* +91 ${cleanWhatsAppPhone(order.retailerMobile || fallbackMobile, '9909923130').slice(-10)}`,
    ...(order.orderNumber ? [`📄 *Reference Order:* \`${order.orderNumber}\``] : []),
    '',
    `*ITEMS TO REPEAT (${items.length})*`,
    ...itemLines,
    '',
    'Please confirm latest PTR batch rate & dispatch schedule.',
    '_Sent via Niyansh Pharma B2B Chemist Portal_',
  ].join('\n');
}
