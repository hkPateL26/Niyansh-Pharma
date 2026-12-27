// Shared B2B Wholesale GST Tax Invoice / Bill Template Generator for Niyansh Pharma
// Corporate Pharma GST Invoice Standard (Mobile WebView + PDF)
import { NP_LOGO_DATA_URI } from './npLogoBase64';

export interface InvoiceItem {
  productName?: string;
  name?: string;
  company?: string;
  manufacturer?: string;
  mfg?: string;
  packing?: string;
  unitsPerBox?: number;
  boxes?: number;
  quantity?: number;
  totalUnits?: number;
  unitPrice?: number;
  rate?: number;
  price?: number;
  mrp?: number;
  discount?: number;
  disc?: number;
  gstRate?: number;
  salesGst?: number;
  pricingMode?: 'mrp' | 'ptr';
  hsnCode?: string;
  batchNumber?: string;
  batchNo?: string;
  batch?: string;
  expiryDate?: string;
  exp?: string;
  bonusUnits?: number;
  freeQty?: number;
  fq?: number;
  lineSubtotal?: number;
  itemTotal?: number;
  lineGst?: number;
}

export interface InvoicePayload {
  invoiceNumber?: string;
  orderNumber?: string;
  invoiceDate?: string;
  createdAt?: string;
  shopName?: string;
  retailerMobile?: string;
  retailerEmail?: string;
  address?: string;
  deliveryAddress?: string;
  city?: string;
  pincode?: string;
  gstin?: string;
  drugLicense?: string;
  drugLicense1?: string;
  drugLicense2?: string;
  pan?: string;
  stateCode?: string;
  outstanding?: number | null;
  billType?: string;
  paymentStatus?: string;
  orderStatus?: string;
  cancelledBy?: string;
  cancelledByName?: string;
  cancelledAt?: string;
  cancellationReason?: string;
  dispatchMode?: string;
  transportName?: string;
  lrOrTrackingNo?: string;
  dispatchDate?: string;
  items?: InvoiceItem[];
  taxableSubtotal?: number;
  totalGstAmount?: number;
  grandTotal?: number;
  finalTotal?: number;
  totalAmount?: number;
  subTotal?: number;
  gstAmount?: number;
  deliveryCharge?: number;
  language?: 'en' | 'gu' | 'hi';
}

function numberToIndianWords(num: number): string {
  const n = Math.round(Number(num) || 0);
  if (n === 0) return 'Zero & Zero Only';

  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const twoDigits = (val: number): string => {
    if (val < 20) return ones[val];
    return tens[Math.floor(val / 10)] + (val % 10 ? ' ' + ones[val % 10] : '');
  };

  const threeDigits = (val: number): string => {
    if (val >= 100) {
      return ones[Math.floor(val / 100)] + ' Hundred' + (val % 100 ? ' ' + twoDigits(val % 100) : '');
    }
    return twoDigits(val);
  };

  const convertCrores = (val: number): string => {
    if (val >= 100) {
      return `${convertBelowCrore(Math.floor(val / 100))} Hundred${val % 100 ? ' ' + convertBelowCrore(val % 100) : ''}`;
    }
    return twoDigits(val);
  };

  const convertBelowCrore = (val: number): string => {
    const l = Math.floor(val / 100000);
    const th = Math.floor((val % 100000) / 1000);
    const r = val % 1000;
    let out = '';
    if (l) out += twoDigits(l) + ' Lakh ';
    if (th) out += twoDigits(th) + ' Thousand ';
    if (r) out += threeDigits(r);
    return out.trim();
  };

  let result = '';
  const crore = Math.floor(n / 10000000);
  const rem = n % 10000000;

  if (crore) result += (crore >= 100 ? convertCrores(crore) : twoDigits(crore)) + ' Crore ';
  if (rem) result += convertBelowCrore(rem);

  return result.trim() + ' & Zero Only';
}

function formatShortDate(dateObj: Date): string {
  const dd = String(dateObj.getDate()).padStart(2, '0');
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const yy = String(dateObj.getFullYear()).slice(-2);
  return `${dd}/${mm}/${yy}`;
}

function formatFullDateTime(dateObj: Date): string {
  const dd = String(dateObj.getDate()).padStart(2, '0');
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const yyyy = dateObj.getFullYear();
  const hh = String(dateObj.getHours()).padStart(2, '0');
  const min = String(dateObj.getMinutes()).padStart(2, '0');
  const ss = String(dateObj.getSeconds()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}:${ss}`;
}

function formatWhatsAppPhone(mobile: string): string {
  const digits = String(mobile || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  if (digits.length >= 11) return digits;
  return '';
}

function formatINR(val: number): string {
  const num = Number(val) || 0;
  return num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function escapeHtml(str: string | number | null | undefined): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildWholesaleInvoiceHtml(payload: InvoicePayload): string {
  const {
    invoiceNumber,
    orderNumber,
    invoiceDate,
    createdAt,
    shopName = 'Retail Chemist Store',
    retailerMobile = 'N/A',
    retailerEmail = '',
    address = '',
    deliveryAddress = '',
    city = '',
    pincode = '',
    gstin = '',
    drugLicense = '',
    drugLicense1 = '',
    drugLicense2 = '',
    pan = '',
    stateCode = '',
    outstanding = null,
    billType = 'Credit',
    paymentStatus = 'Pending',
    orderStatus = '',
    cancelledBy = '',
    cancelledByName = '',
    cancelledAt = '',
    cancellationReason = '',
    dispatchMode = '',
    transportName = '',
    lrOrTrackingNo = '',
    dispatchDate = '',
    items = [],
    taxableSubtotal = 0,
    totalGstAmount = 0,
    grandTotal = 0,
    finalTotal = 0,
    totalAmount = 0,
    subTotal = 0,
    gstAmount = 0,
    deliveryCharge = 0,
    language = 'en',
  } = payload;

  const safeOrderNo = invoiceNumber || orderNumber || `DB-T/${Date.now().toString().slice(-4)}`;
  const dateObj = invoiceDate ? new Date(invoiceDate) : createdAt ? new Date(createdAt) : new Date();
  const validDate = Number.isNaN(dateObj.getTime()) ? new Date() : dateObj;
  const shortDate = formatShortDate(validDate);
  const fullDateTime = formatFullDateTime(validDate);
  const logoSrc = NP_LOGO_DATA_URI;

  let sumQty = 0;
  let sumFq = 0;
  let sumTaxable = 0;
  let sumGst = 0;
  const gstSlabsMap = new Map<number, { taxable: number; sgst: number; cgst: number }>();

  const rowsHtml = items
    .map((item, idx) => {
      const qty = Number(item.boxes ?? item.quantity ?? item.totalUnits) || 1;
      const fq = Number(item.bonusUnits ?? item.freeQty ?? item.fq) || 0;
      const units = Number(item.totalUnits) || qty * (Number(item.unitsPerBox) || 1);
      const rate = Number(item.unitPrice ?? item.rate ?? item.price) || 0;
      const mrp = Number(item.mrp) || 0;
      const disc = Number(item.discount ?? item.disc) || 0;
      const gstRate =
        typeof item.gstRate === 'number' && Number.isFinite(item.gstRate)
          ? item.gstRate
          : typeof item.salesGst === 'number' && Number.isFinite(item.salesGst)
          ? item.salesGst
          : 5;

      const lineTaxable =
        Number(item.lineSubtotal ?? item.itemTotal) ||
        Math.round(units * rate * (1 - disc / 100) * 100) / 100;
      const isMrpMode = item.pricingMode === 'mrp' && mrp > 0;
      const mrpGross = isMrpMode ? Math.round(units * mrp * 100) / 100 : 0;
      const lineGst =
        Number(item.lineGst) ||
        (isMrpMode
          ? Math.round((mrpGross - lineTaxable) * 100) / 100
          : Math.round(((lineTaxable * gstRate) / 100) * 100) / 100);

      sumQty += qty;
      sumFq += fq;
      sumTaxable += lineTaxable;
      sumGst += lineGst;

      const slabKey = Number.isFinite(gstRate) ? gstRate : 5;
      const prevSlab = gstSlabsMap.get(slabKey) || { taxable: 0, sgst: 0, cgst: 0 };
      const halfGst = Math.round((lineGst / 2) * 100) / 100;
      gstSlabsMap.set(slabKey, {
        taxable: prevSlab.taxable + lineTaxable,
        sgst: prevSlab.sgst + halfGst,
        cgst: prevSlab.cgst + (lineGst - halfGst),
      });

      const mfgShort = String(item.company || item.manufacturer || item.mfg || '')
        .trim()
        .slice(0, 8)
        .toUpperCase();
      const packText = item.packing || (item.unitsPerBox ? `${item.unitsPerBox}U` : '-');
      const lineTotal = Math.round((lineTaxable + lineGst) * 100) / 100;

      return `
        <tr>
          <td class="num">${idx + 1}</td>
          <td class="center">${escapeHtml(item.hsnCode || '30049099')}</td>
          <td class="prod-name">
            <div>${escapeHtml(item.productName || item.name || '')}</div>
            ${item.batchNumber || item.batchNo || item.batch || item.expiryDate || item.exp ? `<div class="prod-sub">${escapeHtml([item.batchNumber || item.batchNo || item.batch ? `B:${item.batchNumber || item.batchNo || item.batch}` : '', item.expiryDate || item.exp ? `E:${item.expiryDate || item.exp}` : ''].filter(Boolean).join(' '))}</div>` : ''}
          </td>
          <td>${escapeHtml(packText)}</td>
          <td>${escapeHtml(mfgShort || '-')}</td>
          <td class="num nowrap">${qty}</td>
          <td class="num nowrap">${fq > 0 ? fq : '-'}</td>
          <td class="num nowrap">${mrp > 0 ? formatINR(mrp) : '-'}</td>
          <td class="num nowrap">${formatINR(rate)}</td>
          <td class="num strong nowrap">${formatINR(lineTotal)}</td>
        </tr>
      `;
    })
    .join('');

  const computedTaxable = Number(taxableSubtotal) > 0 ? Number(taxableSubtotal) : Math.round(sumTaxable * 100) / 100;
  const computedGst = Number(totalGstAmount) > 0 ? Number(totalGstAmount) : Math.round(sumGst * 100) / 100;
  const sgst = Math.round((computedGst / 2) * 100) / 100;
  const cgst = Math.round((computedGst - sgst) * 100) / 100;
  const exactGrand = Number(grandTotal) > 0 ? Number(grandTotal) : Number(finalTotal) > 0 ? Number(finalTotal) : Number(totalAmount) > 0 ? Number(totalAmount) : computedTaxable + computedGst;
  const roundedGrand = Math.round(exactGrand);
  const roundingOff = Math.round((roundedGrand - exactGrand) * 100) / 100;

  const slabRows =
    gstSlabsMap.size > 0
      ? Array.from(gstSlabsMap.entries())
          .map(([rate, vals]) => {
            const halfRate = rate / 2;
            return `
              <tr>
                <td class="num">${formatINR(vals.taxable)}</td>
                <td class="num">${halfRate}</td>
                <td class="num">${halfRate}</td>
                <td class="num">${formatINR(vals.sgst)}</td>
                <td class="num">${formatINR(vals.cgst)}</td>
                <td class="num">0.00</td>
                <td class="num">0.00</td>
              </tr>
            `;
          })
          .join('')
      : `
        <tr>
          <td class="num">${formatINR(computedTaxable)}</td>
          <td class="num">2.5</td>
          <td class="num">2.5</td>
          <td class="num">${formatINR(sgst)}</td>
          <td class="num">${formatINR(cgst)}</td>
          <td class="num">0.00</td>
          <td class="num">0.00</td>
        </tr>
      `;

  const waPhone = formatWhatsAppPhone(retailerMobile);
  const waLines = [
    `*NIYANSH PHARMA - GST Tax Invoice*`,
    `Bill #: ${safeOrderNo}`,
    `Date: ${shortDate}`,
    `To: ${shopName}`,
    `Items: ${items.length} | Qty: ${Math.round(sumQty)}${sumFq > 0 ? ` (+${Math.round(sumFq)} Free)` : ''}`,
    `Taxable: Rs.${computedTaxable.toFixed(2)}`,
    `SGST: Rs.${sgst.toFixed(2)} | CGST: Rs.${cgst.toFixed(2)}`,
    `*Grand Total: Rs.${roundedGrand.toFixed(2)}*`,
    ...(String(orderStatus || '').trim().toLowerCase() === 'cancelled' ? [`Status: CANCELLED (Not Dispatched)`] : []),
  ];
  const waUrl = waPhone
    ? `https://wa.me/${waPhone}?text=${encodeURIComponent(waLines.join('\n'))}`
    : `https://wa.me/?text=${encodeURIComponent(waLines.join('\n'))}`;

  const resolvedBillType = billType || (String(paymentStatus).toLowerCase().includes('paid') ? 'Paid' : 'Credit');
  const fullAddress = [deliveryAddress, city, pincode].filter(Boolean).join(', ') || address;
  const isCancelled = String(orderStatus || '').trim().toLowerCase() === 'cancelled';
  const cancelActor = String(cancelledByName || cancelledBy || '').trim();
  const cancelReasonText = String(cancellationReason || '').trim();
  const cancelDateObj = cancelledAt ? new Date(cancelledAt) : null;
  const cancelDateLabel =
    cancelDateObj && !Number.isNaN(cancelDateObj.getTime())
      ? formatFullDateTime(cancelDateObj)
      : '';
  const cancelMetaParts = [
    cancelReasonText ? `Reason: ${cancelReasonText}` : '',
    cancelActor ? `Cancelled By: ${cancelActor}` : '',
    cancelDateLabel ? `Date: ${cancelDateLabel}` : '',
  ].filter(Boolean);
  const isDispatched = !isCancelled && ['Dispatched', 'Delivered'].includes(String(orderStatus || ''));
  const hasRealDispatch = isDispatched && Boolean(dispatchMode || transportName || lrOrTrackingNo);

  return `<!DOCTYPE html>
<html lang="${escapeHtml(language)}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>NIYANSH PHARMA - Tax Invoice ${escapeHtml(safeOrderNo)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: 'Plus Jakarta Sans', 'Segoe UI', Arial, sans-serif;
      margin: 0;
      padding: 8px;
      color: #0F172A;
      background: #FFFFFF;
      font-size: 10px;
      line-height: 1.35;
      font-variant-numeric: tabular-nums;
      position: relative;
    }
    .watermark {
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      width: 300px;
      opacity: 0.06;
      z-index: 0;
      pointer-events: none;
    }
    .sheet {
      position: relative;
      z-index: 1;
      width: 100%;
      max-width: 960px;
      margin: 0 auto;
      background: transparent;
      border: 1px solid #CBD5E1;
      border-radius: 6px;
      overflow: hidden;
    }
    .corp-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 10px;
      padding: 10px 12px;
      border-bottom: 2px solid #07223B;
      background: rgba(248, 250, 252, 0.9);
    }
    .corp-brand {
      display: flex;
      gap: 8px;
      align-items: flex-start;
      flex: 1.3;
      min-width: 0;
    }
    .corp-logo {
      width: 40px;
      height: 40px;
      object-fit: contain;
      border-radius: 6px;
      border: 1px solid #E2E8F0;
      background: #FFFFFF;
      padding: 3px;
      flex-shrink: 0;
    }
    .company-name {
      font-size: 13.5px;
      font-weight: 800;
      color: #07223B;
      letter-spacing: 0.2px;
      margin-bottom: 2px;
    }
    .addr-line {
      font-size: 8.5px;
      color: #475569;
      margin-bottom: 2px;
      overflow-wrap: break-word;
    }
    .meta-row {
      font-size: 8.8px;
      color: #334155;
      margin-bottom: 1px;
      overflow-wrap: break-word;
    }
    .inv-badge-col {
      text-align: right;
      flex: 0.7;
      min-width: 135px;
    }
    .tax-badge {
      display: inline-block;
      background: #07223B;
      color: #FFFFFF;
      font-size: 10.5px;
      font-weight: 800;
      letter-spacing: 0.6px;
      padding: 4px 9px;
      border-radius: 4px;
      margin-bottom: 5px;
    }
    .tax-badge-cancelled {
      background: #DC2626;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .cancelled-watermark {
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%) rotate(-28deg);
      font-size: 56px;
      font-weight: 900;
      letter-spacing: 10px;
      text-transform: uppercase;
      color: rgba(220, 38, 38, 0.16);
      border: 6px double rgba(220, 38, 38, 0.22);
      border-radius: 10px;
      padding: 10px 26px;
      white-space: nowrap;
      pointer-events: none;
      user-select: none;
      z-index: 20;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .cancelled-strip {
      background: #FEF2F2;
      border-bottom: 1.5px solid #DC2626;
      color: #991B1B;
      font-size: 9.2px;
      font-weight: 700;
      padding: 6px 12px;
      display: flex;
      flex-wrap: wrap;
      gap: 4px 12px;
      align-items: center;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .inv-meta-line {
      font-size: 9px;
      color: #334155;
      margin-bottom: 1.5px;
    }
    .inv-meta-line strong {
      color: #07223B;
    }
    .party-dispatch-grid {
      display: grid;
      grid-template-columns: 1.15fr 0.85fr;
      border-bottom: 1px solid #CBD5E1;
    }
    .grid-box {
      padding: 8px 10px;
      min-width: 0;
    }
    .grid-box-left {
      border-right: 1px solid #CBD5E1;
    }
    .box-label {
      font-size: 8.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: #07223B;
      margin-bottom: 3px;
    }
    .party-name {
      font-size: 11px;
      font-weight: 800;
      color: #0F172A;
      margin-bottom: 2px;
      text-transform: uppercase;
      overflow-wrap: break-word;
    }
    .table-wrap {
      width: 100%;
    }
    table.items-table {
      width: 100%;
      table-layout: fixed;
      border-collapse: collapse;
      font-size: 8.2px;
      box-sizing: border-box;
    }
    table.items-table th {
      background: #F8FAFC;
      color: #07223B;
      border-bottom: 1px solid #CBD5E1;
      border-right: 1px solid #E2E8F0;
      padding: 5px 3px;
      text-align: left;
      font-weight: 800;
      overflow: hidden;
    }
    table.items-table th:last-child,
    table.items-table td:last-child {
      border-right: none;
    }
    table.items-table td {
      padding: 4px 3px;
      border-bottom: 1px solid #E2E8F0;
      border-right: 1px solid #E2E8F0;
      vertical-align: top;
      color: #1E293B;
      overflow-wrap: break-word;
      word-break: break-word;
    }
    table.items-table td.prod-name {
      font-weight: 600;
    }
    .prod-sub {
      font-size: 7.5px;
      color: #64748B;
      font-weight: 400;
      margin-top: 1px;
    }
    .num { text-align: right !important; font-variant-numeric: tabular-nums; }
    .nowrap { white-space: nowrap !important; word-break: normal !important; }
    .center { text-align: center !important; }
    .strong { font-weight: 800; color: #07223B; }
    .table-subtotal-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
      background: #F8FAFC;
      border-bottom: 1px solid #CBD5E1;
      padding: 5px 10px;
      font-size: 8.8px;
      font-weight: 700;
      color: #334155;
    }
    .bottom-section {
      display: grid;
      grid-template-columns: 1.4fr 1fr;
      border-bottom: 1px solid #CBD5E1;
    }
    .bottom-left {
      border-right: 1px solid #CBD5E1;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      min-width: 0;
    }
    table.gst-table {
      width: 100%;
      table-layout: fixed;
      border-collapse: collapse;
      font-size: 8.2px;
      border-bottom: 1px solid #CBD5E1;
    }
    table.gst-table th, table.gst-table td {
      border-right: 1px solid #E2E8F0;
      padding: 4px 3px;
      text-align: right;
      overflow-wrap: break-word;
    }
    table.gst-table th:last-child, table.gst-table td:last-child {
      border-right: none;
    }
    table.gst-table th {
      background: #F8FAFC;
      color: #07223B;
      border-bottom: 1px solid #CBD5E1;
      font-weight: 800;
    }
    .words-box {
      padding: 8px 10px;
      font-weight: 700;
      font-size: 9.2px;
      color: #07223B;
    }
    .bottom-right {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      min-width: 0;
    }
    .totals-rows {
      padding: 6px 10px;
      font-size: 9.2px;
    }
    .tot-line {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      padding: 2px 0;
      color: #334155;
    }
    .grand-box {
      border-top: 1px solid #07223B;
      background: #07223B;
      color: #FFFFFF;
      padding: 8px 10px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 12px;
      font-weight: 800;
    }
    .sign-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      padding: 8px 12px 10px;
      font-size: 8.8px;
      font-weight: 600;
      color: #475569;
      border-bottom: 1px solid #CBD5E1;
    }
    .footer-bar {
      display: flex;
      justify-content: space-between;
      padding: 5px 12px;
      font-size: 8.5px;
      font-weight: 600;
      color: #64748B;
      background: #F8FAFC;
      flex-wrap: wrap;
      gap: 6px;
    }
    @media print {
      @page { size: A4 portrait; margin: 10mm; }
      body {
        background: #FFFFFF;
        padding: 0;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      .sheet { border: 1px solid #CBD5E1; }
      .cancelled-watermark,
      .tax-badge-cancelled,
      .cancelled-strip {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
    }
  </style>
</head>
<body>
  <img class="watermark" src="${logoSrc}" alt="" />
  ${isCancelled ? '<div class="cancelled-watermark">CANCELLED</div>' : ''}
  <div class="sheet">
    <div class="corp-header">
      <div class="corp-brand">
        <img class="corp-logo" src="${logoSrc}" alt="NIYANSH PHARMA" />
        <div>
          <div class="company-name">NIYANSH PHARMA</div>
          <div class="addr-line">BLOCK NO.52B, FIRST FLOOR, PANCHAYAT NAGAR - RAM PARK MAIN ROAD, UNI. ROAD, RAJKOT</div>
          <div class="meta-row"><strong>Ph:</strong> 9909923770, 9909923130 &nbsp;|&nbsp; <strong>DL:</strong> 20B-264618, 21B-264619</div>
          <div class="meta-row"><strong>GSTIN:</strong> 24BVXPP6108F2Z7 &nbsp;|&nbsp; <strong>PAN:</strong> BVXPP6108F &nbsp;|&nbsp; <strong>FSSAI:</strong> 20726030000567</div>
        </div>
      </div>

      <div class="inv-badge-col">
        <div class="tax-badge${isCancelled ? ' tax-badge-cancelled' : ''}">${isCancelled ? 'CANCELLED INVOICE' : 'TAX INVOICE'}</div>
        <div class="inv-meta-line">Invoice No: <strong>${escapeHtml(safeOrderNo)}</strong></div>
        <div class="inv-meta-line">Date: <strong>${escapeHtml(shortDate)}</strong></div>
        <div class="inv-meta-line">Payment Terms: <strong>${escapeHtml(isCancelled ? 'Cancelled' : resolvedBillType)}</strong></div>
        <div class="inv-meta-line" style="color:${isCancelled ? '#B91C1C' : '#64748B'};">${isCancelled ? 'Void — Not Valid for Dispatch' : 'Original for Recipient'}</div>
      </div>
    </div>
    ${isCancelled ? `
    <div class="cancelled-strip">
      <span><strong>ORDER CANCELLED — NOT DISPATCHED</strong></span>
      ${cancelMetaParts.length ? `<span>${escapeHtml(cancelMetaParts.join('  •  '))}</span>` : ''}
    </div>` : ''}

    <div class="party-dispatch-grid">
      <div class="grid-box grid-box-left">
        <div class="box-label">Billed &amp; Shipped To</div>
        <div class="party-name">${escapeHtml(shopName)}</div>
        ${fullAddress ? `<div class="addr-line">${escapeHtml(fullAddress)}</div>` : ''}
        <div class="meta-row"><strong>Ph:</strong> ${escapeHtml(retailerMobile)} &nbsp;|&nbsp; <strong>GSTIN:</strong> ${escapeHtml(gstin || 'Unregistered')}</div>
        <div class="meta-row"><strong>DL No:</strong> ${escapeHtml(drugLicense || drugLicense1 || 'N/A')}${drugLicense2 ? `, ${escapeHtml(drugLicense2)}` : ''} &nbsp;|&nbsp; <strong>PAN:</strong> ${escapeHtml(pan || 'N/A')}</div>
        ${retailerEmail ? `<div class="meta-row"><strong>Email:</strong> ${escapeHtml(retailerEmail)}</div>` : ''}
      </div>

      <div class="grid-box">
        <div class="box-label">Dispatch &amp; Transport</div>
        ${isCancelled ? `
          <div class="meta-row" style="color:#B91C1C;"><strong>Dispatch Status:</strong> Cancelled (Not Dispatched)</div>
        ` : hasRealDispatch ? `
          ${dispatchMode ? `<div class="meta-row"><strong>Mode:</strong> ${escapeHtml(dispatchMode)}</div>` : ''}
          ${transportName ? `<div class="meta-row"><strong>Transport / Courier:</strong> ${escapeHtml(transportName)}</div>` : ''}
          ${lrOrTrackingNo ? `<div class="meta-row"><strong>LR / Bilty / Tracking:</strong> ${escapeHtml(lrOrTrackingNo)}</div>` : ''}
          ${dispatchDate ? `<div class="meta-row"><strong>Dispatch Date:</strong> ${escapeHtml(dispatchDate)}</div>` : ''}
        ` : `
          <div class="meta-row"><strong>Dispatch Status:</strong> Pending Dispatch</div>
        `}
        ${stateCode ? `<div class="meta-row"><strong>State Code:</strong> ${escapeHtml(stateCode)}</div>` : ''}
      </div>
    </div>

    <div class="table-wrap">
      <table class="items-table">
        <colgroup>
          <col style="width: 4%;" />
          <col style="width: 9%;" />
          <col style="width: 22%;" />
          <col style="width: 8%;" />
          <col style="width: 8%;" />
          <col style="width: 8%;" />
          <col style="width: 5%;" />
          <col style="width: 11%;" />
          <col style="width: 11%;" />
          <col style="width: 14%;" />
        </colgroup>
        <thead>
          <tr>
            <th class="num">Sr</th>
            <th class="center">HSN</th>
            <th>Product</th>
            <th>Pack</th>
            <th>Mfg</th>
            <th class="num nowrap">Qty</th>
            <th class="num nowrap">FQ</th>
            <th class="num nowrap">MRP</th>
            <th class="num nowrap">PTR</th>
            <th class="num nowrap">Amount</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
    </div>

    <div class="table-subtotal-bar">
      <span>Generated: ${escapeHtml(fullDateTime)}</span>
      <span>Qty: ${Math.round(sumQty)}${sumFq > 0 ? ` (+${Math.round(sumFq)} Free)` : ''}</span>
      <span>Taxable: ₹${formatINR(computedTaxable)}</span>
    </div>

    <div class="bottom-section">
      <div class="bottom-left">
        <table class="gst-table">
          <thead>
            <tr>
              <th>Taxable</th>
              <th>SGST%</th>
              <th>CGST%</th>
              <th>SGST</th>
              <th>CGST</th>
              <th>IGST%</th>
              <th>IGST</th>
            </tr>
          </thead>
          <tbody>
            ${slabRows}
          </tbody>
        </table>

        <div class="words-box">
          Amount in Words: Rupees ${escapeHtml(numberToIndianWords(roundedGrand))}
        </div>
      </div>

      <div class="bottom-right">
        <div class="totals-rows">
          <div class="tot-line"><span>Taxable Amount</span><span>₹${formatINR(computedTaxable)}</span></div>
          <div class="tot-line"><span>SGST</span><span>₹${formatINR(sgst)}</span></div>
          <div class="tot-line"><span>CGST</span><span>₹${formatINR(cgst)}</span></div>
          <div class="tot-line"><span>Rounding Off</span><span>₹${formatINR(roundingOff)}</span></div>
          ${typeof outstanding === 'number' && Number.isFinite(outstanding) ? `<div class="tot-line"><span><strong>Outstanding</strong></span><span><strong>₹${formatINR(outstanding)}</strong></span></div>` : ''}
        </div>
        <div class="grand-box">
          <span>Grand Total</span>
          <span>₹${formatINR(roundedGrand)}</span>
        </div>
      </div>
    </div>

    <div class="sign-row">
      <div>Subject to RAJKOT Jurisdiction &bull; E &amp; O.E.</div>
      <div style="text-align:right;">
        <div style="color:#07223B;font-weight:800;">For, NIYANSH PHARMA</div>
        <div style="margin-top:12px;">Authorized Signatory</div>
      </div>
    </div>

    <div class="footer-bar">
      <span>18% Interest P.A. will be charged after due date</span>
      <span>Page 1 of 1</span>
    </div>
  </div>
</body>
</html>`;
}

export function generateWholesaleInvoiceCsv(payload: InvoicePayload): string {
  const {
    orderNumber,
    invoiceNumber,
    invoiceDate,
    createdAt,
    shopName = 'Retail Chemist Store',
    retailerMobile = 'N/A',
    gstin = '',
    items = [],
    subTotal = 0,
    gstAmount = 0,
    grandTotal = 0,
    finalTotal = 0,
    totalAmount = 0,
  } = payload;

  const now = new Date();
  const dateISO = now.toISOString().split('T')[0];
  const orderDate = createdAt ? new Date(createdAt) : invoiceDate ? new Date(invoiceDate) : now;
  const orderDateStr = formatShortDate(Number.isNaN(orderDate.getTime()) ? now : orderDate);
  const invoiceNo = invoiceNumber || orderNumber || `DB-T-${Date.now().toString().slice(-4)}`;

  const escCsv = (v: string | number | null | undefined): string => `"${String(v ?? '').replace(/"/g, '""')}"`;

  const metaHeader = [
    `"NIYANSH PHARMA - GST TAX INVOICE"`,
    `${escCsv(`Bill #: ${invoiceNo}`)},${escCsv(`Date: ${orderDateStr}`)},${escCsv(`To: ${shopName}`)},${escCsv(`Ph: ${retailerMobile}`)},${escCsv(`GSTIN: ${gstin}`)}`,
    '""',
  ];

  const headers = [
    'Sr.', 'HSN', 'Product', 'Pack', 'Mfg', 'Qty', 'FQ', 'MRP', 'Batch', 'Exp.', 'Rate', 'Disc', 'Taxable', 'GST%', 'Amount'
  ];

  const rows = (items || []).map((item, idx) => {
    const qty = Number(item.boxes ?? item.quantity ?? item.totalUnits) || 1;
    const fq = Number(item.bonusUnits ?? item.freeQty ?? item.fq) || 0;
    const units = Number(item.totalUnits) || qty * (Number(item.unitsPerBox) || 1);
    const rate = Number(item.unitPrice ?? item.rate ?? item.price) || 0;
    const mrp = Number(item.mrp) || 0;
    const disc = Number(item.discount ?? item.disc) || 0;
    const gstRate = item.gstRate !== undefined ? Number(item.gstRate) : (item.salesGst !== undefined ? Number(item.salesGst) : 5);
    const taxable = Number(item.lineSubtotal ?? item.itemTotal) || Math.round(units * rate * (1 - disc / 100) * 100) / 100;
    const mfg = String(item.company || item.manufacturer || item.mfg || '').trim().slice(0, 8).toUpperCase();
    const pack = item.packing || (item.unitsPerBox ? `${item.unitsPerBox}U` : '');

    return [
      idx + 1,
      escCsv(item.hsnCode || '30049099'),
      escCsv(item.productName || item.name || ''),
      escCsv(pack),
      escCsv(mfg),
      qty.toFixed(1),
      fq.toFixed(1),
      mrp > 0 ? mrp.toFixed(2) : '-',
      escCsv(item.batchNumber || item.batchNo || item.batch || ''),
      escCsv(item.expiryDate || item.exp || ''),
      rate.toFixed(2),
      disc.toFixed(1),
      taxable.toFixed(2),
      gstRate,
      taxable.toFixed(2)
    ];
  });

  const subTotalVal = Number(subTotal) || 0;
  const gstAmt = Number(gstAmount) || 0;
  const exactGrand = Number(grandTotal) > 0 ? Number(grandTotal) : Number(finalTotal) > 0 ? Number(finalTotal) : Number(totalAmount) > 0 ? Number(totalAmount) : subTotalVal + gstAmt;
  const grandTotalVal = Math.round(exactGrand);

  rows.push([]);
  rows.push([
    '"SUMMARY"',
    escCsv(`Bill #: ${invoiceNo}`),
    escCsv(shopName),
    '""', '""', '""', '""', '""', '""', '""', '""', '""',
    escCsv(`Taxable: ${subTotalVal.toFixed(2)}`),
    escCsv(`GST: ${gstAmt.toFixed(2)}`),
    escCsv(`Grand Total: ${grandTotalVal.toFixed(2)}`)
  ]);

  const csvContent = '\uFEFF' + [...metaHeader, headers.join(','), ...rows.map((r) => (Array.isArray(r) ? r.join(',') : ''))].join('\n');
  return csvContent;
}