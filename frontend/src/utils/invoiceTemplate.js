// Shared B2B Wholesale GST Tax Invoice / Bill Template Generator for Niyansh Pharma

function numberToIndianWords(num) {
  const n = Math.round(Number(num) || 0);
  if (n === 0) return 'Zero & Zero Only';

  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const twoDigits = (val) => {
    if (val < 20) return ones[val];
    return tens[Math.floor(val / 10)] + (val % 10 ? ' ' + ones[val % 10] : '');
  };

  const threeDigits = (val) => {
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

function formatShortDate(dateObj) {
  const dd = String(dateObj.getDate()).padStart(2, '0');
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const yy = String(dateObj.getFullYear()).slice(-2);
  return `${dd}/${mm}/${yy}`;
}

function formatFullDateTime(dateObj) {
  const dd = String(dateObj.getDate()).padStart(2, '0');
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const yyyy = dateObj.getFullYear();
  const hh = String(dateObj.getHours()).padStart(2, '0');
  const min = String(dateObj.getMinutes()).padStart(2, '0');
  const ss = String(dateObj.getSeconds()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}:${ss}`;
}

function formatWhatsAppPhone(mobile) {
  const digits = String(mobile || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  if (digits.length >= 11) return digits;
  return '';
}

export function buildWholesaleInvoiceHtml({
  invoiceNumber,
  invoiceDate,
  shopName = 'Retail Chemist Store',
  retailerMobile = 'N/A',
  retailerEmail = '',
  address = '',
  gstin = '',
  drugLicense = '',
  pan = '',
  stateCode = '',
  outstanding = null,
  billType = 'Credit',
  items = [],
  taxableSubtotal = 0,
  totalGstAmount = 0,
  grandTotal = 0,
  paymentStatus = 'Pending',
  orderStatus = '',
  cancelledBy = '',
  cancelledByName = '',
  cancelledAt = '',
  cancellationReason = '',
  language = 'en'
}) {
  const safeOrderNo = invoiceNumber || `DB-T/${Date.now().toString().slice(-4)}`;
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
    cancelDateLabel ? `Date: ${cancelDateLabel}` : ''
  ].filter(Boolean);
  const dateObj = invoiceDate ? new Date(invoiceDate) : new Date();
  const validDate = Number.isNaN(dateObj.getTime()) ? new Date() : dateObj;
  const shortDate = formatShortDate(validDate);
  const fullDateTime = formatFullDateTime(validDate);
  const origin = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
  const logoSrc = origin ? `${origin}/logo-header.png` : '/logo-header.png';
  const qrSrc = origin ? `${origin}/kotak-upi-qr.jpg` : '/kotak-upi-qr.jpg';

  const escapeHtml = (str) =>
    String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  let sumQty = 0;
  let sumFq = 0;
  let sumTaxable = 0;
  let sumGst = 0;
  const gstSlabsMap = new Map();

  const rowsHtml = items
    .map((item, idx) => {
      const qty = Number(item.boxes ?? item.quantity ?? item.totalUnits) || 1;
      const fq = Number(item.bonusUnits ?? item.freeQty ?? item.fq) || 0;
      const units = Number(item.totalUnits) || qty * (Number(item.unitsPerBox) || 1);
      const rate = Number(item.unitPrice ?? item.rate ?? item.price) || 0;
      const mrp = Number(item.mrp) || 0;
      const disc = Number(item.discount ?? item.disc) || 0;
      const gstRate =
        item.gstRate !== undefined && item.gstRate !== null && item.gstRate !== ''
          ? Number(item.gstRate)
          : item.salesGst !== undefined && item.salesGst !== null && item.salesGst !== ''
            ? Number(item.salesGst)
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
        cgst: prevSlab.cgst + (lineGst - halfGst)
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
  const exactGrand = Number(grandTotal) > 0 ? Number(grandTotal) : computedTaxable + computedGst;
  const roundedGrand = Math.round(exactGrand);
  const roundingOff = Math.round((roundedGrand - exactGrand) * 100) / 100;

  const slabRows =
    gstSlabsMap.size > 0
      ? Array.from(gstSlabsMap.entries()).map(([rate, vals]) => {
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
        }).join('')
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
    `KOTAK BANK | A/C: 99099 23130 | IFSC: KKBK0002805`
  ];
  const waUrl = waPhone
    ? `https://wa.me/${waPhone}?text=${encodeURIComponent(waLines.join('\n'))}`
    : `https://wa.me/?text=${encodeURIComponent(waLines.join('\n'))}`;

  const resolvedBillType = billType || (String(paymentStatus).toLowerCase().includes('paid') ? 'Paid' : 'Credit');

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
      position: relative;
      max-width: 980px;
      margin: 0 auto;
      background: #ffffff;
      border: 1.5px solid #000000;
      padding: 0;
      overflow: hidden;
    }
    .cancelled-watermark {
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%) rotate(-28deg);
      font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      font-size: 76px;
      font-weight: 900;
      letter-spacing: 12px;
      text-transform: uppercase;
      color: rgba(220, 38, 38, 0.16);
      border: 6px double rgba(220, 38, 38, 0.22);
      border-radius: 10px;
      padding: 10px 30px;
      white-space: nowrap;
      pointer-events: none;
      user-select: none;
      z-index: 20;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .cancelled-badge {
      display: inline-block;
      background: #dc2626;
      color: #ffffff;
      font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.7px;
      padding: 2px 7px;
      border-radius: 3px;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .cancelled-strip {
      background: #fef2f2;
      border-bottom: 1.5px solid #dc2626;
      color: #991b1b;
      font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      font-size: 10.5px;
      font-weight: 700;
      padding: 5px 10px;
      display: flex;
      flex-wrap: wrap;
      gap: 6px 14px;
      align-items: center;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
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
      body {
        background: #ffffff;
        padding: 0;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      .toolbar { display: none !important; }
      .sheet { border: 1.5px solid #000000; overflow: visible; }
      .cancelled-watermark,
      .cancelled-badge,
      .cancelled-strip {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span style="font-size:13px;font-weight:700;color:#334155;">NIYANSH PHARMA • GST Tax Invoice (${escapeHtml(safeOrderNo)})</span>
    <div class="toolbar-actions">
      <button type="button" class="btn btn-print" onclick="window.print()">Print / Save PDF</button>
      <a class="btn btn-wa" href="${escapeHtml(waUrl)}" target="_blank" rel="noopener noreferrer">Send on WhatsApp</a>
      <button type="button" class="btn btn-close" onclick="window.close()">Close</button>
    </div>
  </div>

  ${isCancelled ? '<div class="cancelled-watermark">CANCELLED</div>' : ''}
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
            <span>${isCancelled ? '<span class="cancelled-badge">CANCELLED INVOICE</span>' : 'GST Tax Invoice'}</span>
            <span>${escapeHtml(isCancelled ? 'VOID' : resolvedBillType)}</span>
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
        ${address ? `<div class="addr-line">${escapeHtml(address)}</div>` : ''}
        <div class="meta-row">Ph: ${escapeHtml(retailerMobile)}${gstin ? ` &nbsp;&nbsp; GSTIN: ${escapeHtml(gstin)}` : ' &nbsp;&nbsp; GSTIN:'}</div>
        ${retailerEmail ? `<div class="meta-row">Email: ${escapeHtml(retailerEmail)}</div>` : ''}
        <div class="meta-row">D.L.NO: ${escapeHtml(drugLicense || '')}</div>
        <div class="meta-row">PAN.. ${escapeHtml(pan || '')} &nbsp;&nbsp;&nbsp;&nbsp; State Code: ${escapeHtml(stateCode || '')}</div>
      </div>
    </div>
    ${isCancelled ? `
    <div class="cancelled-strip">
      <span><strong>CANCELLED (NOT DISPATCHED)</strong></span>
      ${cancelMetaParts.length ? `<span>${escapeHtml(cancelMetaParts.join('  •  '))}</span>` : ''}
    </div>` : ''}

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
          ${outstanding !== null && outstanding !== undefined && outstanding !== '' ? `<div class="tot-line"><span><strong>Outstanding:</strong></span><span><strong>${Number(outstanding).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></span></div>` : ''}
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

export function openWholesaleInvoiceWindow(invoicePayload) {
  const html = buildWholesaleInvoiceHtml(invoicePayload);
  const safeOrderNo = invoicePayload?.invoiceNumber || `DB-T-${Date.now().toString().slice(-4)}`;
  const items = Array.isArray(invoicePayload?.items) ? invoicePayload.items : [];
  const calcSub = Number(invoicePayload?.taxableSubtotal) || items.reduce((s, it) => s + (Number(it.lineSubtotal ?? it.itemTotal) || 0), 0);
  const calcGst = Number(invoicePayload?.totalGstAmount) || items.reduce((s, it) => s + (Number(it.lineGst) || 0), 0);
  const exactGrand = Number(invoicePayload?.grandTotal) > 0 ? Number(invoicePayload.grandTotal) : calcSub + calcGst;
  const roundedGrand = Math.round(exactGrand);
  const upiUri = `upi://pay?pa=9909923130@kotak&pn=NIYANSH%20PHARMA&am=${roundedGrand.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Bill ${safeOrderNo}`)}`;

  const printWin = window.open('', '_blank');
  if (printWin) {
    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
    import('qrcode')
      .then((qrMod) => {
        const QRCode = qrMod.default || qrMod;
        return QRCode.toDataURL(upiUri, { width: 180, margin: 1 });
      })
      .then((dataUrl) => {
        try {
          const qrImg = printWin.document.getElementById('np-upi-qr');
          if (qrImg && dataUrl) qrImg.src = dataUrl;
        } catch (_) {}
      })
      .catch(() => {});
    setTimeout(() => {
      try {
        printWin.focus();
      } catch (_) {}
    }, 300);
    return true;
  }

  // Fallback if popup blocker intercepted window.open('', '_blank')
  try {
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return true;
  } catch (_) {
    return false;
  }
}

export function downloadWholesaleInvoiceCsv(order) {
  if (!order) return false;
  const now = new Date();
  const dateISO = now.toISOString().split('T')[0];
  const orderDate = order.createdAt ? new Date(order.createdAt) : now;
  const orderDateStr = formatShortDate(Number.isNaN(orderDate.getTime()) ? now : orderDate);
  const invoiceNo = order.orderNumber || order.invoiceNumber || `DB-T-${Date.now().toString().slice(-4)}`;
  const escCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

  const metaHeader = [
    `"NIYANSH PHARMA - GST TAX INVOICE"`,
    `${escCsv(`Bill #: ${invoiceNo}`)},${escCsv(`Date: ${orderDateStr}`)},${escCsv(`To: ${order.shopName || 'Chemist Store'}`)},${escCsv(`Ph: ${order.retailerMobile || 'N/A'}`)},${escCsv(`GSTIN: ${order.gstin || ''}`)}`,
    '""'
  ];

  const headers = [
    'Sr.', 'HSN', 'Product', 'Pack', 'Mfg', 'Qty', 'FQ', 'MRP', 'Batch', 'Exp.', 'Rate', 'Disc', 'Taxable', 'GST%', 'Amount'
  ];

  const rows = (order.items || []).map((item, idx) => {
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

  const subTotal = Number(order.subTotal) || 0;
  const gstAmt = Number(order.gstAmount) || 0;
  const grandTotal = Math.round(Number(order.grandTotal) || (subTotal + gstAmt));

  rows.push([]);
  rows.push([
    '"SUMMARY"',
    escCsv(`Bill #: ${invoiceNo}`),
    escCsv(order.shopName || 'Chemist'),
    '""', '""', '""', '""', '""', '""', '""', '""', '""',
    escCsv(`Taxable: ${subTotal.toFixed(2)}`),
    escCsv(`GST: ${gstAmt.toFixed(2)}`),
    escCsv(`Grand Total: ${grandTotal.toFixed(2)}`)
  ]);

  const csvContent = '\uFEFF' + [...metaHeader, headers.join(','), ...rows.map((r) => (Array.isArray(r) ? r.join(',') : ''))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `Niyansh_Pharma_Invoice_${invoiceNo}_${dateISO}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return true;
}

async function fetchImageAsDataUrl(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch (_) {
    return null;
  }
}

export async function downloadWholesaleInvoicePdf(invoicePayload = {}) {
  const {
    invoiceNumber,
    invoiceDate,
    shopName = 'Retail Chemist Store',
    retailerMobile = 'N/A',
    address = '',
    gstin = '',
    drugLicense = '',
    pan = '',
    stateCode = '',
    outstanding = null,
    billType = 'Credit',
    items = [],
    taxableSubtotal = 0,
    totalGstAmount = 0,
    grandTotal = 0,
    paymentStatus = 'Pending',
    orderStatus = '',
    cancelledBy = '',
    cancelledByName = '',
    cancelledAt = '',
    cancellationReason = ''
  } = invoicePayload;
  const isCancelled = String(orderStatus || '').trim().toLowerCase() === 'cancelled';
  const cancelActor = String(cancelledByName || cancelledBy || '').trim();
  const cancelReasonText = String(cancellationReason || '').trim();
  const cancelDateObj = cancelledAt ? new Date(cancelledAt) : null;
  const cancelDateLabel =
    cancelDateObj && !Number.isNaN(cancelDateObj.getTime())
      ? formatFullDateTime(cancelDateObj)
      : '';
  const cancelMetaParts = [
    'CANCELLED (NOT DISPATCHED)',
    cancelReasonText ? `Reason: ${cancelReasonText}` : '',
    cancelActor ? `By: ${cancelActor}` : '',
    cancelDateLabel ? `On: ${cancelDateLabel}` : ''
  ].filter(Boolean);

  const [{ jsPDF }, autoTableMod, qrMod] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
    import('qrcode')
  ]);
  const autoTable = autoTableMod.default || autoTableMod;
  const QRCode = qrMod.default || qrMod;

  const safeOrderNo = invoiceNumber || `DB-T-${Date.now().toString().slice(-4)}`;
  const safeFileNo = String(safeOrderNo).replace(/[^a-zA-Z0-9_-]/g, '_');
  const dateObj = invoiceDate ? new Date(invoiceDate) : new Date();
  const validDate = Number.isNaN(dateObj.getTime()) ? new Date() : dateObj;
  const shortDate = formatShortDate(validDate);
  const fullDateTime = formatFullDateTime(validDate);
  const resolvedBillType = billType || (String(paymentStatus).toLowerCase().includes('paid') ? 'Paid' : 'Credit');

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const margin = 8;
  const pageW = doc.internal.pageSize.getWidth();
  const contentW = pageW - margin * 2; // 194mm

  // Load logo & generate UPI QR in parallel
  const origin = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
  const logoUrl = origin ? `${origin}/logo-header.png` : '/logo-header.png';

  let sumQty = 0;
  let sumFq = 0;
  let sumTaxable = 0;
  let sumGst = 0;
  const gstSlabsMap = new Map();

  const tableRows = items.map((item, idx) => {
    const qty = Number(item.boxes ?? item.quantity ?? item.totalUnits) || 1;
    const fq = Number(item.bonusUnits ?? item.freeQty ?? item.fq) || 0;
    const units = Number(item.totalUnits) || qty * (Number(item.unitsPerBox) || 1);
    const rate = Number(item.unitPrice ?? item.rate ?? item.price) || 0;
    const mrp = Number(item.mrp) || 0;
    const disc = Number(item.discount ?? item.disc) || 0;
    const gstRate =
      item.gstRate !== undefined && item.gstRate !== null && item.gstRate !== ''
        ? Number(item.gstRate)
        : item.salesGst !== undefined && item.salesGst !== null && item.salesGst !== ''
          ? Number(item.salesGst)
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
      cgst: prevSlab.cgst + (lineGst - halfGst)
    });

    const mfgShort = String(item.company || item.manufacturer || item.mfg || '').trim().slice(0, 7).toUpperCase();
    const packText = item.packing || (item.unitsPerBox ? `${item.unitsPerBox}U` : '');

    return [
      String(idx + 1),
      String(item.hsnCode || '30049099'),
      String(item.productName || item.name || ''),
      String(packText),
      mfgShort,
      qty.toFixed(1),
      fq.toFixed(1),
      mrp > 0 ? mrp.toFixed(2) : '-',
      String(item.batchNumber || item.batchNo || item.batch || ''),
      String(item.expiryDate || item.exp || ''),
      rate.toFixed(2),
      disc.toFixed(1),
      lineTaxable.toFixed(2),
      String(slabKey),
      lineTaxable.toFixed(2)
    ];
  });

  const computedTaxable = Number(taxableSubtotal) > 0 ? Number(taxableSubtotal) : Math.round(sumTaxable * 100) / 100;
  const computedGst = Number(totalGstAmount) > 0 ? Number(totalGstAmount) : Math.round(sumGst * 100) / 100;
  const sgst = Math.round((computedGst / 2) * 100) / 100;
  const cgst = Math.round((computedGst - sgst) * 100) / 100;
  const exactGrand = Number(grandTotal) > 0 ? Number(grandTotal) : computedTaxable + computedGst;
  const roundedGrand = Math.round(exactGrand);
  const roundingOff = Math.round((roundedGrand - exactGrand) * 100) / 100;

  const upiUri = `upi://pay?pa=9909923130@kotak&pn=NIYANSH%20PHARMA&am=${roundedGrand.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Bill ${safeOrderNo}`)}`;
  const [logoDataUrl, qrDataUrl] = await Promise.all([
    fetchImageAsDataUrl(logoUrl),
    QRCode.toDataURL(upiUri, { width: 160, margin: 1 }).catch(() => null)
  ]);

  // Outer header box (y: 8 to 38)
  const headerY = margin;
  const headerH = 30;
  const col1W = 73;
  const col2W = 46;
  const col3W = contentW - col1W - col2W; // 75mm

  doc.setDrawColor(0);
  doc.setLineWidth(0.35);
  doc.rect(margin, headerY, contentW, headerH);
  doc.line(margin + col1W, headerY, margin + col1W, headerY + headerH);
  doc.line(margin + col1W + col2W, headerY, margin + col1W + col2W, headerY + headerH);

  // Header Left
  doc.setFont('times', 'bold');
  doc.setFontSize(9.5);
  doc.text('NIYANSH PHARMA', margin + 2, headerY + 4.2);
  doc.setFont('times', 'normal');
  doc.setFontSize(7.2);
  const leftAddr = doc.splitTextToSize('BLOCK NO.52B, FIRST FLOOR,PANCHAYAT NAGAR-RAM PARK MAIN ROAD,UNI. ROAD , RAJKOT', col1W - 4);
  doc.text(leftAddr, margin + 2, headerY + 7.8);
  const addrBottom = headerY + 7.8 + leftAddr.length * 3;
  doc.setFont('times', 'bold');
  doc.text('Ph. : 9909923770, 9909923130', margin + 2, addrBottom + 0.5);
  doc.setFont('times', 'normal');
  doc.text('D.L.No.:20B, 264618, 21B, 264619', margin + 2, addrBottom + 3.8);
  doc.text('GSTIN: 24BVXPP6108F2Z7', margin + 2, addrBottom + 7.0);
  doc.text('PAN No.BVXPP6108F', margin + 2, addrBottom + 10.2);
  doc.text('FSSAI NO.20726030000567', margin + 2, addrBottom + 13.4);

  // Header Center
  const cX = margin + col1W;
  doc.setFont('times', 'bold');
  if (isCancelled) {
    doc.setFillColor(220, 38, 38);
    doc.rect(cX + 2, headerY + 1.4, 29, 4.4, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(6.8);
    doc.text('CANCELLED INVOICE', cX + 16.5, headerY + 4.4, { align: 'center' });
    doc.setTextColor(220, 38, 38);
    doc.setFontSize(7.8);
    doc.text('VOID', cX + col2W - 2, headerY + 4.4, { align: 'right' });
    doc.setTextColor(0, 0, 0);
  } else {
    doc.setFontSize(8.5);
    doc.text('GST Tax Invoice', cX + 2, headerY + 4.2);
    doc.text(String(resolvedBillType), cX + col2W - 2, headerY + 4.2, { align: 'right' });
  }
  doc.setFontSize(7.6);
  doc.text(`Bill # ${safeOrderNo}`, cX + 2, headerY + 8.0);
  doc.text(shortDate, cX + col2W - 2, headerY + 8.0, { align: 'right' });
  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, 'PNG', cX + 7, headerY + 10.5, 32, 16);
    } catch (_) {}
  }

  // Header Right
  const rX = margin + col1W + col2W;
  doc.setFont('times', 'normal');
  doc.setFontSize(7.5);
  doc.text('To,', rX + 2, headerY + 4.2);
  doc.setFont('times', 'bold');
  doc.text('Original / Duplicate', rX + col3W - 2, headerY + 4.2, { align: 'right' });
  doc.setFontSize(8.8);
  const partyLines = doc.splitTextToSize(String(shopName).toUpperCase(), col3W - 4);
  doc.text(partyLines, rX + 2, headerY + 8.2);
  doc.setFont('times', 'normal');
  doc.setFontSize(7.2);
  let rY = headerY + 8.2 + partyLines.length * 3.4;
  if (address) {
    const addrLines = doc.splitTextToSize(String(address), col3W - 4);
    doc.text(addrLines.slice(0, 2), rX + 2, rY);
    rY += Math.min(2, addrLines.length) * 3.1;
  }
  doc.text(`Ph: ${retailerMobile}   GSTIN: ${gstin || ''}`, rX + 2, rY + 1.5);
  doc.text(`D.L.NO: ${drugLicense || ''}`, rX + 2, rY + 4.8);
  doc.text(`PAN.. ${pan || ''}   State Code: ${stateCode || ''}`, rX + 2, rY + 8.1);

  let tableStartY = headerY + headerH;
  if (isCancelled) {
    const cancelStripText = doc.splitTextToSize(cancelMetaParts.join('  •  '), contentW - 4);
    const cancelBarH = Math.max(6, cancelStripText.length * 3.4 + 2.6);
    doc.setFillColor(254, 242, 242);
    doc.setDrawColor(220, 38, 38);
    doc.setLineWidth(0.35);
    doc.rect(margin, tableStartY, contentW, cancelBarH, 'FD');
    doc.setTextColor(153, 27, 27);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.0);
    doc.text(cancelStripText, margin + 2, tableStartY + 4.1);
    doc.setTextColor(0, 0, 0);
    doc.setDrawColor(0);
    tableStartY += cancelBarH;
  }

  // Items Table
  autoTable(doc, {
    startY: tableStartY,
    margin: { left: margin, right: margin },
    tableWidth: contentW,
    head: [['Sr.', 'HSN', 'Product', 'Pack', 'Mfg', 'Qty', 'FQ', 'MRP', 'Batch', 'Exp.', 'Rate', 'Disc', 'Taxable', 'GST%', 'Amount']],
    body: tableRows,
    theme: 'grid',
    styles: {
      font: 'times',
      fontSize: 6.8,
      cellPadding: 1.1,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.15,
      overflow: 'linebreak'
    },
    headStyles: {
      fillColor: [255, 255, 255],
      textColor: [0, 0, 0],
      fontStyle: 'bold',
      lineWidth: 0.25
    },
    columnStyles: {
      0: { halign: 'right', cellWidth: 6.5 },
      1: { halign: 'center', cellWidth: 13 },
      2: { halign: 'left', cellWidth: 37 },
      3: { halign: 'left', cellWidth: 12 },
      4: { halign: 'left', cellWidth: 10 },
      5: { halign: 'right', cellWidth: 8.5 },
      6: { halign: 'right', cellWidth: 7.5 },
      7: { halign: 'right', cellWidth: 11.5 },
      8: { halign: 'left', cellWidth: 15 },
      9: { halign: 'center', cellWidth: 9.5 },
      10: { halign: 'right', cellWidth: 11.5 },
      11: { halign: 'right', cellWidth: 7.5 },
      12: { halign: 'right', cellWidth: 14.5 },
      13: { halign: 'right', cellWidth: 8 },
      14: { halign: 'right', cellWidth: 22 }
    }
  });

  let curY = (doc.lastAutoTable?.finalY || headerY + headerH + 20);
  if (curY > 230) {
    doc.addPage();
    curY = margin;
  }

  // Subtotal Bar
  const subBarH = 5.5;
  doc.setDrawColor(0);
  doc.setLineWidth(0.3);
  doc.rect(margin, curY, contentW, subBarH);
  doc.setFont('times', 'normal');
  doc.setFontSize(7.5);
  doc.text(fullDateTime, margin + 2, curY + 3.8);
  doc.text(`${Math.round(sumQty)}   ${sumFq.toFixed(2)}`, margin + 96, curY + 3.8, { align: 'right' });
  doc.text(computedTaxable.toFixed(2), margin + contentW - 2, curY + 3.8, { align: 'right' });
  curY += subBarH;

  // Bottom 2-column section
  const leftBoxW = 122;
  const rightBoxW = contentW - leftBoxW; // 72mm
  const slabBody =
    gstSlabsMap.size > 0
      ? Array.from(gstSlabsMap.entries()).map(([rate, vals]) => [
          vals.taxable.toFixed(2),
          String(rate / 2),
          String(rate / 2),
          vals.sgst.toFixed(2),
          vals.cgst.toFixed(2),
          '0.00',
          '0.00'
        ])
      : [[computedTaxable.toFixed(2), '2.5', '2.5', sgst.toFixed(2), cgst.toFixed(2), '0.00', '0.00']];

  autoTable(doc, {
    startY: curY,
    margin: { left: margin, right: pageW - (margin + leftBoxW) },
    tableWidth: leftBoxW,
    head: [['Taxable', 'SGST%', 'CGST%', 'SGST', 'CGST', 'IGST%', 'IGST']],
    body: slabBody,
    theme: 'grid',
    styles: {
      font: 'times',
      fontSize: 7.2,
      cellPadding: 1.2,
      halign: 'right',
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.2
    },
    headStyles: {
      fillColor: [226, 232, 240],
      textColor: [0, 0, 0],
      fontStyle: 'bold'
    }
  });

  const gstTableEnd = doc.lastAutoTable?.finalY || curY + 12;
  const bottomBoxH = Math.max(36, gstTableEnd - curY + 24);
  doc.rect(margin, curY, contentW, bottomBoxH);
  doc.line(margin + leftBoxW, curY, margin + leftBoxW, curY + bottomBoxH);

  // Left: Rupees in words + UPI ID + QR
  doc.setFont('times', 'bold');
  doc.setFontSize(7.5);
  const wordsLines = doc.splitTextToSize(`Rupees: ${numberToIndianWords(roundedGrand)}`, leftBoxW - 30);
  doc.text(wordsLines, margin + 2, gstTableEnd + 5);
  doc.text('UPI ID:    9909923130@kotak', margin + 2, curY + bottomBoxH - 4);
  if (qrDataUrl) {
    try {
      doc.addImage(qrDataUrl, 'PNG', margin + leftBoxW - 24, curY + bottomBoxH - 23, 21, 21);
    } catch (_) {}
  }

  // Right: SGST, CGST, Rounding Off, Outstanding, Grand Total
  const rColX = margin + leftBoxW;
  doc.setFont('times', 'normal');
  doc.setFontSize(8);
  let tY = curY + 4.5;
  doc.text('SGST', rColX + 3, tY);
  doc.text(sgst.toFixed(2), margin + contentW - 3, tY, { align: 'right' });
  tY += 4.5;
  doc.text('CGST', rColX + 3, tY);
  doc.text(cgst.toFixed(2), margin + contentW - 3, tY, { align: 'right' });
  tY += 4.5;
  doc.text('Rounding Off', rColX + 3, tY);
  doc.text(roundingOff.toFixed(2), margin + contentW - 3, tY, { align: 'right' });
  if (outstanding !== null && outstanding !== undefined && outstanding !== '') {
    tY += 4.5;
    doc.setFont('times', 'bold');
    doc.text('Outstanding:', rColX + 3, tY);
    doc.text(Number(outstanding).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), margin + contentW - 3, tY, { align: 'right' });
  }

  const grandH = 9;
  const grandY = curY + bottomBoxH - grandH;
  doc.setFillColor(226, 232, 240);
  doc.rect(rColX, grandY, rightBoxW, grandH, 'FD');
  doc.setFont('times', 'bold');
  doc.setFontSize(10.5);
  doc.text('Grand Total   Rs.', rColX + 3, grandY + 6);
  doc.text(roundedGrand.toFixed(2), margin + contentW - 3, grandY + 6, { align: 'right' });

  curY += bottomBoxH;

  // Footer
  doc.setFont('times', 'bold');
  doc.setFontSize(7.5);
  doc.text('KOTAK BANK   AC no.99099 23130   IFSC CODE : KKBK0002805', margin + 2, curY + 4.5);
  doc.text('For, NIYANSH PHARMA', margin + contentW - 2, curY + 4.5, { align: 'right' });

  doc.setFont('times', 'normal');
  doc.setFontSize(7.2);
  doc.text('Subject to RAJKOT Jurisdiction', margin + 2, curY + 13.5);
  doc.text('E & O.E.', margin + 52, curY + 13.5);
  doc.text('18% Interest P.a. Will be Charges after due date', margin + 74, curY + 13.5);
  doc.setFont('times', 'bold');
  doc.text('Page 1 of 1', margin + 144, curY + 13.5);
  doc.text('Authorized Signatory', margin + contentW - 2, curY + 13.5, { align: 'right' });

  if (isCancelled) {
    const totalPages = typeof doc.getNumberOfPages === 'function' ? doc.getNumberOfPages() : 1;
    const pageH = doc.internal.pageSize.getHeight();
    for (let p = 1; p <= totalPages; p += 1) {
      doc.setPage(p);
      doc.saveGraphicsState();
      if (typeof doc.GState === 'function') {
        doc.setGState(new doc.GState({ opacity: 0.16 }));
        doc.setTextColor(220, 38, 38);
      } else {
        doc.setTextColor(240, 196, 196);
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(66);
      doc.text('CANCELLED', pageW / 2 + 8, pageH / 2 + 22, {
        align: 'center',
        angle: 30
      });
      doc.restoreGraphicsState();
    }
  }

  doc.save(`Niyansh_Pharma_Invoice_${safeFileNo}.pdf`);
  return true;
}
