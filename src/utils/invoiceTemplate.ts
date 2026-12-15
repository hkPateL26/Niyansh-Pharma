// Shared B2B Wholesale GST Tax Invoice / Bill Template Generator for Niyansh Pharma
// TypeScript port of the web version (frontend/src/utils/invoiceTemplate.js)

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

  let result = '';
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const rest = n % 1000;

  if (crore) result += twoDigits(crore) + ' Crore ';
  if (lakh) result += twoDigits(lakh) + ' Lakh ';
  if (thousand) result += twoDigits(thousand) + ' Thousand ';
  if (rest) result += threeDigits(rest);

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
  const logoSrc = 'https://niyanshpharma.com/logo-header.png';
  const qrSrc = 'https://niyanshpharma.com/kotak-upi-qr.jpg';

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
      const packText = item.packing || (item.unitsPerBox ? `${item.unitsPerBox}U` : '');
      const expText = item.expiryDate || item.exp || '';
      const batchText = item.batchNumber || item.batchNo || item.batch || '';

      return `
        <tr>
          <td class="num">${idx + 1}</td>
          <td class="center">${escapeHtml(item.hsnCode || '30049099')}</td>
          <td class="prod-name">${escapeHtml(item.productName || item.name || '')}</td>
          <td>${escapeHtml(packText)}</td>
          <td>${escapeHtml(mfgShort)}</td>
          <td class="num">${qty.toFixed(1)}</td>
          <td class="num">${fq.toFixed(1)}</td>
          <td class="num">${mrp > 0 ? mrp.toFixed(2) : '-'}</td>
          <td>${escapeHtml(batchText)}</td>
          <td class="center">${escapeHtml(expText)}</td>
          <td class="num">${rate.toFixed(2)}</td>
          <td class="num">${disc.toFixed(1)}</td>
          <td class="num">${lineTaxable.toFixed(2)}</td>
          <td class="num">${slabKey}</td>
          <td class="num">${lineTaxable.toFixed(2)}</td>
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
                <td class="num">${vals.taxable.toFixed(2)}</td>
                <td class="num">${halfRate}</td>
                <td class="num">${halfRate}</td>
                <td class="num">${vals.sgst.toFixed(2)}</td>
                <td class="num">${vals.cgst.toFixed(2)}</td>
                <td class="num">0.00</td>
                <td class="num">0.00</td>
              </tr>
            `;
          })
          .join('')
      : `
        <tr>
          <td class="num">${computedTaxable.toFixed(2)}</td>
          <td class="num">2.5</td>
          <td class="num">2.5</td>
          <td class="num">${sgst.toFixed(2)}</td>
          <td class="num">${cgst.toFixed(2)}</td>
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
    `Items: ${items.length} | Qty: ${sumQty.toFixed(1)}${sumFq > 0 ? ` (+${sumFq.toFixed(1)} Free)` : ''}`,
    `Taxable: Rs.${computedTaxable.toFixed(2)}`,
    `SGST: Rs.${sgst.toFixed(2)} | CGST: Rs.${cgst.toFixed(2)}`,
    `*Grand Total: Rs.${roundedGrand.toFixed(2)}*`,
    ``,
    `UPI ID: 9909923130@kotak`,
    `KOTAK BANK | A/C: 99099 23130 | IFSC: KKBK0002805`,
  ];
  const waUrl = waPhone
    ? `https://wa.me/${waPhone}?text=${encodeURIComponent(waLines.join('\n'))}`
    : `https://wa.me/?text=${encodeURIComponent(waLines.join('\n'))}`;

  const resolvedBillType = billType || (String(paymentStatus).toLowerCase().includes('paid') ? 'Paid' : 'Credit');

  const fullAddress = [deliveryAddress, city, pincode].filter(Boolean).join(', ') || address;

  return `<!DOCTYPE html>
<html lang="${escapeHtml(language)}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>NIYANSH PHARMA - GST Tax Invoice ${escapeHtml(safeOrderNo)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: "Times New Roman", Times, Georgia, serif;
      margin: 0;
      padding: 14px;
      color: #000000;
      background: #f1f5f9;
      font-size: 11px;
      line-height: 1.28;
    }
    .toolbar {
      max-width: 980px;
      margin: 0 auto 10px auto;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
      font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
    }
    .toolbar-actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .btn {
      border: none;
      padding: 9px 15px;
      border-radius: 7px;
      font-weight: 700;
      font-size: 13px;
      cursor: pointer;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .btn-print { background: #0c3d6c; color: #ffffff; }
    .btn-wa { background: #16a34a; color: #ffffff; }
    .btn-close { background: #e2e8f0; color: #1e293b; }
    .sheet {
      max-width: 980px;
      margin: 0 auto;
      background: #ffffff;
      border: 1.5px solid #000000;
      padding: 0;
    }
    .header-grid {
      display: grid;
      grid-template-columns: 1.28fr 0.72fr 1.28fr;
      border-bottom: 1.5px solid #000000;
    }
    .header-left, .header-center, .header-right {
      padding: 6px 8px;
    }
    .header-center {
      border-left: 1px solid #000000;
      border-right: 1px solid #000000;
      text-align: center;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      align-items: center;
    }
    .company-name {
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 0.2px;
      margin-bottom: 2px;
    }
    .addr-line {
      font-size: 10.5px;
      margin-bottom: 2px;
    }
    .meta-row {
      font-size: 10.5px;
      margin-bottom: 1px;
    }
    .inv-title-row {
      width: 100%;
      display: flex;
      justify-content: space-between;
      font-size: 11.5px;
      font-weight: 700;
    }
    .bill-row {
      width: 100%;
      display: flex;
      justify-content: space-between;
      font-size: 10.5px;
      font-weight: 700;
      margin-top: 2px;
    }
    .logo-box {
      margin: 6px 0 2px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .logo-box img {
      max-height: 54px;
      max-width: 150px;
      object-fit: contain;
    }
    .to-top {
      display: flex;
      justify-content: space-between;
      font-size: 10.5px;
      margin-bottom: 2px;
    }
    .party-name {
      font-size: 12.5px;
      font-weight: 700;
      margin-bottom: 2px;
      text-transform: uppercase;
    }
    .table-wrap {
      width: 100%;
      overflow-x: auto;
    }
    table.items-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 10.5px;
    }
    table.items-table th {
      border-bottom: 1.5px solid #000000;
      border-right: 1px solid #94a3b8;
      padding: 4px 4px;
      text-align: left;
      font-weight: 700;
      background: #ffffff;
      white-space: nowrap;
    }
    table.items-table th:last-child,
    table.items-table td:last-child {
      border-right: none;
    }
    table.items-table td {
      padding: 2.5px 4px;
      border-right: 1px solid #cbd5e1;
      vertical-align: top;
      white-space: nowrap;
    }
    table.items-table td.prod-name {
      white-space: normal;
      min-width: 155px;
    }
    .num { text-align: right !important; }
    .center { text-align: center !important; }
    .table-subtotal-bar {
      display: grid;
      grid-template-columns: 1.6fr 0.7fr 0.5fr 1fr;
      border-top: 1.5px solid #000000;
      border-bottom: 1.5px solid #000000;
      padding: 3px 8px;
      font-size: 10.5px;
      font-weight: 600;
    }
    .bottom-section {
      display: grid;
      grid-template-columns: 1.85fr 1fr;
      border-bottom: 1.5px solid #000000;
    }
    .bottom-left {
      border-right: 1.5px solid #000000;
      padding: 0;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    table.gst-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 10.5px;
      border-bottom: 1.5px solid #000000;
    }
    table.gst-table th, table.gst-table td {
      border-right: 1px solid #000000;
      padding: 3px 6px;
      text-align: right;
    }
    table.gst-table th:last-child, table.gst-table td:last-child {
      border-right: none;
    }
    table.gst-table th {
      background: #e2e8f0;
      border-bottom: 1px solid #000000;
      font-weight: 700;
    }
    .words-upi-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 8px 10px;
      gap: 12px;
    }
    .upi-qr img {
      width: 82px;
      height: 82px;
      object-fit: contain;
      border: 1px solid #cbd5e1;
    }
    .bottom-right {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .totals-rows {
      padding: 6px 10px;
      font-size: 11px;
    }
    .tot-line {
      display: flex;
      justify-content: space-between;
      padding: 2px 0;
    }
    .grand-box {
      border-top: 1.5px solid #000000;
      background: #e2e8f0;
      padding: 7px 10px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 14px;
      font-weight: 700;
    }
    .bank-row {
      display: flex;
      justify-content: space-between;
      padding: 5px 8px 16px;
      font-size: 10.5px;
      font-weight: 700;
    }
    .footer-bar {
      display: flex;
      justify-content: space-between;
      padding: 4px 8px 6px;
      font-size: 10px;
      font-weight: 600;
      flex-wrap: wrap;
      gap: 8px;
    }
    @media (max-width: 720px) {
      body { padding: 6px; }
      .header-grid, .bottom-section { grid-template-columns: 1fr; }
      .header-center { border-left: none; border-right: none; border-top: 1px solid #000000; border-bottom: 1px solid #000000; }
      .bottom-left { border-right: none; border-bottom: 1.5px solid #000000; }
    }
    @media print {
      @page { size: A4 portrait; margin: 8mm; }
      body { background: #ffffff; padding: 0; }
      .toolbar { display: none !important; }
      .sheet { border: 1.5px solid #000000; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span style="font-size:13px;font-weight:700;color:#334155;">NIYANSH PHARMA &bull; GST Tax Invoice (${escapeHtml(safeOrderNo)})</span>
    <div class="toolbar-actions">
      <button type="button" class="btn btn-print" onclick="window.print()">Print / Save PDF</button>
      <a class="btn btn-wa" href="${escapeHtml(waUrl)}" target="_blank" rel="noopener noreferrer">Send on WhatsApp</a>
      <button type="button" class="btn btn-close" onclick="window.close()">Close</button>
    </div>
  </div>

  <div class="sheet">
    <div class="header-grid">
      <div class="header-left">
        <div class="company-name">NIYANSH PHARMA</div>
        <div class="addr-line">BLOCK NO.52B, FIRST FLOOR,PANCHAYAT NAGAR-RAM PARK MAIN ROAD,UNI. ROAD , RAJKOT</div>
        <div class="meta-row"><strong>Ph. : 9909923770, 9909923130</strong></div>
        <div class="meta-row">D.L.No.:20B, 264618, 21B, 264619</div>
        <div class="meta-row">GSTIN: 24BVXPP6108F2Z7</div>
        <div class="meta-row">PAN No.BVXPP6108F</div>
        <div class="meta-row">FSSAI NO.20726030000567</div>
      </div>

      <div class="header-center">
        <div style="width:100%;">
          <div class="inv-title-row">
            <span>GST Tax Invoice</span>
            <span>${escapeHtml(resolvedBillType)}</span>
          </div>
          <div class="bill-row">
            <span>Bill # ${escapeHtml(safeOrderNo)}</span>
            <span>${escapeHtml(shortDate)}</span>
          </div>
        </div>
        <div class="logo-box">
          <img src="${escapeHtml(logoSrc)}" alt="NIYANSH PHARMA" onerror="this.style.display='none'" />
        </div>
      </div>

      <div class="header-right">
        <div class="to-top">
          <span>To,</span>
          <strong>Original / Duplicate</strong>
        </div>
        <div class="party-name">${escapeHtml(shopName)}</div>
        ${fullAddress ? `<div class="addr-line">${escapeHtml(fullAddress)}</div>` : ''}
        <div class="meta-row">Ph: ${escapeHtml(retailerMobile)}${gstin ? ` &nbsp;&nbsp; GSTIN: ${escapeHtml(gstin)}` : ' &nbsp;&nbsp; GSTIN:'}</div>
        ${retailerEmail ? `<div class="meta-row">Email: ${escapeHtml(retailerEmail)}</div>` : ''}
        <div class="meta-row">D.L.NO: ${escapeHtml(drugLicense || drugLicense1 || '')}</div>
        <div class="meta-row">PAN.. ${escapeHtml(pan || '')} &nbsp;&nbsp;&nbsp;&nbsp; State Code: ${escapeHtml(stateCode || '')}</div>
      </div>
    </div>

    <div class="table-wrap">
      <table class="items-table">
        <thead>
          <tr>
            <th class="num">Sr.</th>
            <th class="center">HSN</th>
            <th>Product</th>
            <th>Pack</th>
            <th>Mfg</th>
            <th class="num">Qty</th>
            <th class="num">FQ</th>
            <th class="num">MRP</th>
            <th>Batch</th>
            <th class="center">Exp.</th>
            <th class="num">Rate</th>
            <th class="num">Disc</th>
            <th class="num">Taxable</th>
            <th class="num">GST%</th>
            <th class="num">Amount</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
    </div>

    <div class="table-subtotal-bar">
      <span>${escapeHtml(fullDateTime)}</span>
      <span class="num">${Math.round(sumQty)} &nbsp;&nbsp; ${sumFq.toFixed(2)}</span>
      <span></span>
      <span class="num">${computedTaxable.toFixed(2)}</span>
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

        <div class="words-upi-row">
          <div>
            <div style="font-weight:700;margin-bottom:8px;">
              Rupees: ${escapeHtml(numberToIndianWords(roundedGrand))}
            </div>
            <div style="font-weight:700;font-size:11px;">
              UPI ID: &nbsp;&nbsp; 9909923130@kotak
            </div>
          </div>
          <div class="upi-qr">
            <img id="np-upi-qr" src="${escapeHtml(qrSrc)}" alt="UPI QR 9909923130@kotak" onerror="this.style.display='none'" />
          </div>
        </div>
      </div>

      <div class="bottom-right">
        <div class="totals-rows">
          <div class="tot-line"><span>SGST</span><span>${sgst.toFixed(2)}</span></div>
          <div class="tot-line"><span>CGST</span><span>${cgst.toFixed(2)}</span></div>
          <div class="tot-line"><span>Rounding Off</span><span>${roundingOff.toFixed(2)}</span></div>
          ${typeof outstanding === 'number' && Number.isFinite(outstanding) ? `<div class="tot-line"><span><strong>Outstanding:</strong></span><span><strong>${outstanding.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></span></div>` : ''}
        </div>
        <div class="grand-box">
          <span>Grand Total &nbsp;&nbsp; ₹</span>
          <span>${roundedGrand.toFixed(2)}</span>
        </div>
      </div>
    </div>

    <div class="bank-row">
      <span>KOTAK BANK &nbsp;&nbsp; AC no.99099 23130 &nbsp; IFSC CODE : KKBK0002805</span>
      <span>For, NIYANSH PHARMA</span>
    </div>

    <div class="footer-bar">
      <span>Subject to RAJKOT Jurisdiction</span>
      <span>E &amp; O.E.</span>
      <span>18% Interest P.a. Will be Charges after due date</span>
      <span>Page 1 of 1</span>
      <span>Authorized Signatory</span>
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