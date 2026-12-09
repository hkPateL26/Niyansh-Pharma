import{w as E}from"./index-FEj7mUDz.js";function O(c){const d=Math.round(Number(c)||0);if(d===0)return"Zero Rupees Only";const i=["","One","Two","Three","Four","Five","Six","Seven","Eight","Nine","Ten","Eleven","Twelve","Thirteen","Fourteen","Fifteen","Sixteen","Thirteen","Eighteen","Nineteen"];i[17]="Seventeen";const p=["","","Twenty","Thirty","Forty","Fifty","Sixty","Seventy","Eighty","Ninety"],a=n=>n<20?i[n]:p[Math.floor(n/10)]+(n%10?" "+i[n%10]:""),v=n=>n>=100?i[Math.floor(n/100)]+" Hundred"+(n%100?" "+a(n%100):""):a(n);let l="";const s=Math.floor(d/1e7),g=Math.floor(d%1e7/1e5),x=Math.floor(d%1e5/1e3),b=d%1e3;return s&&(l+=a(s)+" Crore "),g&&(l+=a(g)+" Lakh "),x&&(l+=a(x)+" Thousand "),b&&(l+=v(b)),l.trim()+" Rupees Only"}function W({invoiceNumber:c,invoiceDate:d,shopName:i="Retail Chemist Store",retailerMobile:p="N/A",retailerEmail:a="",gstin:v="",drugLicense:l="",items:s=[],taxableSubtotal:g=0,totalGstAmount:x=0,grandTotal:b=0,totalBoxes:n=0,totalUnits:I=0,totalSchemeBonusUnits:$=0,totalSchemeSavings:A=0,paymentStatus:G="Pending",trackingId:w="",dispatchDetails:o=null,language:N="en"}){const T=c||`NP-INV-${Date.now().toString().slice(-6)}`,R=(d?new Date(d):new Date).toLocaleDateString(E(N),{day:"2-digit",month:"short",year:"numeric"}),S=Number(g)||s.reduce((t,r)=>t+(Number(r.lineSubtotal||r.itemTotal)||0),0),u=Number(x)||s.reduce((t,r)=>{const m=Number(r.lineSubtotal||r.itemTotal)||0,f=r.gstRate!==void 0?Number(r.gstRate):12;return t+(Number(r.lineGst)||Math.round(m*f/100*100)/100)},0),k=Number(b)||S+u,P=Math.round(u/2*100)/100,M=Math.round((u-P)*100)/100,B=Number(n)||s.reduce((t,r)=>t+(Number(r.boxes||r.quantity)||0),0),H=Number(I)||s.reduce((t,r)=>t+(Number(r.totalUnits)||(Number(r.boxes||r.quantity)||1)*(Number(r.unitsPerBox)||1)),0),e=t=>String(t||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"),C=s.map((t,r)=>{const m=Number(t.boxes||t.quantity)||1,f=Number(t.totalUnits)||m*(Number(t.unitsPerBox)||1),z=Number(t.unitPrice||t.price)||0,F=t.gstRate!==void 0?Number(t.gstRate):12,y=Number(t.lineSubtotal||t.itemTotal)||f*z,U=Number(t.lineGst)||Math.round(y*F/100*100)/100,j=Number(t.lineTotal)||y+U,h=Number(t.bonusUnits)||0;return`
      <tr>
        <td style="text-align:center;">${r+1}</td>
        <td>
          <strong>${e(t.productName||t.name)}</strong>
          ${t.company?`<div class="muted">${e(t.company)}${t.form?` • ${e(t.form)}`:""}</div>`:""}
          ${t.composition?`<div class="muted">${e(t.composition)}</div>`:""}
          ${t.scheme?`<div class="scheme-tag">Scheme: ${e(t.scheme)}${h>0?` (+${h} Free)`:""}</div>`:""}
        </td>
        <td style="text-align:center;">${e(t.hsnCode||"3004")}</td>
        <td>${e(t.packing||`${t.unitsPerBox||10} Units/Box`)}</td>
        <td class="text-right">${m} Box<div class="muted">(${f} U)</div></td>
        <td class="text-right">${h>0?`+${h}`:"-"}</td>
        <td class="text-right">₹${z.toFixed(2)}</td>
        <td class="text-right">${F}%</td>
        <td class="text-right">₹${y.toFixed(2)}</td>
        <td class="text-right"><strong>₹${j.toFixed(2)}</strong></td>
      </tr>
    `}).join("");return`<!DOCTYPE html>
<html lang="${e(N)}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Niyansh Pharma - GST Tax Invoice ${e(T)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      margin: 0;
      padding: 18px;
      color: #0f172a;
      background: #f8fafc;
      line-height: 1.4;
    }
    .sheet {
      max-width: 960px;
      margin: 0 auto;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      padding: 22px;
      box-shadow: 0 4px 18px rgba(0, 0, 0, 0.06);
      position: relative;
      overflow: hidden;
    }
    .watermark {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      pointer-events: none;
      z-index: 0;
      user-select: none;
    }
    .watermark span {
      font-size: clamp(32px, 8vw, 68px);
      font-weight: 900;
      letter-spacing: 8px;
      color: rgba(12, 61, 108, 0.045);
      transform: rotate(-28deg);
      white-space: nowrap;
    }
    .sheet > *:not(.watermark) {
      position: relative;
      z-index: 1;
    }
    .toolbar {
      max-width: 960px;
      margin: 0 auto 12px auto;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }
    .btn-print {
      background: #0c3d6c;
      color: #ffffff;
      border: none;
      padding: 10px 18px;
      border-radius: 8px;
      font-weight: 700;
      font-size: 14px;
      cursor: pointer;
    }
    .btn-close {
      background: #e2e8f0;
      color: #334155;
      border: none;
      padding: 10px 14px;
      border-radius: 8px;
      font-weight: 700;
      font-size: 14px;
      cursor: pointer;
    }
    .header {
      border-bottom: 2px solid #0c3d6c;
      padding-bottom: 14px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      flex-wrap: wrap;
    }
    .title { color: #0c3d6c; font-size: 22px; font-weight: 900; letter-spacing: 0.3px; margin-bottom: 2px; }
    .subtitle { font-size: 11.5px; color: #475569; }
    .inv-meta { text-align: right; }
    .badge {
      display: inline-block;
      padding: 3px 10px;
      font-size: 11px;
      font-weight: 800;
      background: #e0f2fe;
      color: #0369a1;
      border-radius: 4px;
      border: 1px solid #bae6fd;
    }
    .details {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px;
      margin: 16px 0;
      font-size: 12.5px;
    }
    .box {
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 10px 12px;
      background: #fcfdff;
    }
    .box-title {
      font-weight: 800;
      color: #0c3d6c;
      border-bottom: 1px solid #e2e8f0;
      padding-bottom: 5px;
      margin-bottom: 6px;
      font-size: 11.5px;
      text-transform: uppercase;
      letter-spacing: 0.4px;
    }
    .table-wrap { width: 100%; overflow-x: auto; -webkit-overflow-scrolling: touch; }
    .box { word-break: break-word; overflow-wrap: anywhere; }
    table.items-table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 8px;
      font-size: 11.5px;
      min-width: 680px;
    }
    table.items-table th {
      background: #f1f5f9;
      color: #0c3d6c;
      font-weight: 800;
      text-align: left;
      padding: 8px 6px;
      border: 1px solid #cbd5e1;
      white-space: nowrap;
    }
    table.items-table td {
      padding: 7px 6px;
      border: 1px solid #e2e8f0;
      vertical-align: top;
    }
    .muted { font-size: 10px; color: #64748b; }
    .scheme-tag { font-size: 10px; color: #ea580c; font-weight: 700; margin-top: 2px; }
    .text-right { text-align: right !important; }
    .bottom-grid {
      display: grid;
      grid-template-columns: 1fr 330px;
      gap: 18px;
      margin-top: 16px;
      align-items: start;
    }
    .words-box {
      border: 1px solid #e2e8f0;
      background: #f8fafc;
      border-radius: 6px;
      padding: 10px 12px;
      font-size: 12px;
    }
    .summary-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12.5px;
    }
    .summary-table td {
      padding: 6px 10px;
      border: 1px solid #cbd5e1;
    }
    .grand-total {
      font-weight: 900;
      font-size: 15px;
      background: #f0fdf4;
      color: #166534;
    }
    .footer {
      margin-top: 28px;
      font-size: 11px;
      color: #64748b;
      border-top: 1px dashed #cbd5e1;
      padding-top: 12px;
      display: flex;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
    }
    @media (max-width: 680px) {
      body { padding: 8px; }
      .sheet { padding: 12px; border-radius: 8px; }
      .toolbar { gap: 8px; }
      .toolbar > div { width: 100%; display: grid !important; grid-template-columns: 1fr 1fr; gap: 8px; }
      .btn-print, .btn-close { width: 100%; padding: 9px 10px; font-size: 13px; }
      .title { font-size: 18px; }
      .details, .bottom-grid { grid-template-columns: 1fr; gap: 10px; }
      .inv-meta { text-align: left; width: 100%; }
      .footer { flex-direction: column; gap: 10px; }
    }
    @media print {
      body { background: #ffffff; padding: 0; }
      .sheet { border: none; box-shadow: none; padding: 0; }
      .toolbar { display: none !important; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span style="font-size:13px;font-weight:700;color:#475569;">Niyansh Pharma • Wholesale GST Tax Invoice Preview</span>
    <div style="display:flex;gap:8px;">
      <button class="btn-print" onclick="window.print()">Print / Save PDF</button>
      <button class="btn-close" onclick="window.close()">Close</button>
    </div>
  </div>

  <div class="sheet">
    <div class="watermark" aria-hidden="true"><span>NIYANSH PHARMA</span></div>
    <div class="header">
      <div>
        <div class="title">NIYANSH PHARMA</div>
        <div class="subtitle"><strong>Wholesale Pharmaceutical &amp; Healthcare Distributors</strong></div>
        <div class="subtitle">Rajkot Wholesale Hub, Gujarat | Contact: +91 99099 23130</div>
        <div class="subtitle">D.L. No.: 20B GJ-RJT-264618, 21B GJ-RJT-264619 | FSSAI: 20726030000567</div>
        <div class="subtitle">GSTIN: <strong>24BVXPP6108F2Z7</strong> | PAN: <strong>BVXPP6108F</strong></div>
      </div>
      <div class="inv-meta">
        <span class="badge">B2B GST TAX INVOICE</span>
        <div style="font-weight:800;margin-top:8px;font-size:14px;color:#0c3d6c;"># ${e(T)}</div>
        <div style="font-size:12px;color:#475569;">Date: ${e(R)}</div>
        <div style="font-size:11.5px;color:#475569;">Status: <strong>${e(G)}</strong></div>
      </div>
    </div>

    <div class="details">
      <div class="box">
        <div class="box-title">Billed To (Retailer / Chemist)</div>
        <div><strong>Store Name:</strong> ${e(i)}</div>
        <div><strong>Mobile:</strong> ${e(p)}</div>
        ${a?`<div><strong>Email:</strong> ${e(a)}</div>`:""}
        <div><strong>GSTIN:</strong> ${e(v||"Unregistered / B2B Exempt")}</div>
        ${l?`<div><strong>Drug License:</strong> ${e(l)}</div>`:""}
      </div>
      <div class="box">
        <div class="box-title">Dispatch &amp; Payment Terms</div>
        <div><strong>Dispatch Hub:</strong> Niyansh Pharma Logistics Desk, Rajkot</div>
        ${w?`<div><strong>Tracking ID:</strong> ${e(w)}</div>`:""}
        ${(o==null?void 0:o.mode)==="in_person"?`<div><strong>Dispatch Mode:</strong> In Person (${e(o.personName||"N/A")} • ${e(o.contact||"")} • ${e(o.dispatchDate||"")})</div>`:""}
        ${(o==null?void 0:o.mode)==="courier"?`<div><strong>Dispatch Mode:</strong> Courier (${e(o.courierName||"N/A")} • ID: ${e(o.trackingId||w||"")} • ${e(o.dispatchDate||"")})</div>`:""}
        ${(o==null?void 0:o.mode)==="transport"?`<div><strong>Dispatch Mode:</strong> Transport (${e(o.transportName||"N/A")} • Bilty No: ${e(o.biltyNo||"")} • ${e(o.dispatchDate||"")})</div>`:""}
        <div><strong>Payment Mode:</strong> Bank NEFT / RTGS / Instant UPI</div>
        <div><strong>UPI ID:</strong> 9909923130@kotak (NIYANSH PHARMA)</div>
        <div><strong>Credit Terms:</strong> Standard 21-Day Trade Credit</div>
      </div>
    </div>

    <div class="table-wrap">
      <table class="items-table">
        <thead>
          <tr>
            <th style="width:28px;text-align:center;">#</th>
            <th>Product Name &amp; Composition</th>
            <th style="text-align:center;">HSN</th>
            <th>Packing</th>
            <th class="text-right">Qty</th>
            <th class="text-right">Free</th>
            <th class="text-right">PTR (₹)</th>
            <th class="text-right">GST %</th>
            <th class="text-right">Taxable (₹)</th>
            <th class="text-right">Total (₹)</th>
          </tr>
        </thead>
        <tbody>
          ${C}
        </tbody>
      </table>
    </div>

    <div class="bottom-grid">
      <div class="words-box">
        <div style="font-weight:800;color:#0c3d6c;margin-bottom:4px;">Invoice Amount in Words:</div>
        <div style="font-weight:700;color:#1e293b;margin-bottom:8px;">${e(O(k))}</div>
        <div style="font-size:11px;color:#64748b;">
          <strong>Total Quantity:</strong> ${s.length} Line Item(s) • ${B} Box(es) • ${H} Unit(s)
          ${$>0?`<br/><strong style="color:#15803d;">Free Scheme Units:</strong> +${$} Units (Value ₹${Number(A).toFixed(2)})`:""}
        </div>
      </div>

      <table class="summary-table">
        <tr>
          <td>Taxable Subtotal (PTR)</td>
          <td class="text-right">₹${S.toFixed(2)}</td>
        </tr>
        <tr>
          <td>CGST (6% / 9%)</td>
          <td class="text-right">₹${P.toFixed(2)}</td>
        </tr>
        <tr>
          <td>SGST (6% / 9%)</td>
          <td class="text-right">₹${M.toFixed(2)}</td>
        </tr>
        <tr>
          <td>Total GST Tax</td>
          <td class="text-right"><strong>₹${u.toFixed(2)}</strong></td>
        </tr>
        <tr class="grand-total">
          <td>Grand Commercial Total</td>
          <td class="text-right">₹${k.toFixed(2)}</td>
        </tr>
      </table>
    </div>

    <div class="footer">
      <div style="flex:1;min-width:220px;">
        <strong>Terms &amp; Conditions:</strong><br/>
        1. Goods once sold will not be taken back unless batch verified for transit damage within 24 hours.<br/>
        2. Subject to Rajkot Jurisdiction. E. &amp; O.E.
      </div>
      <div style="text-align:right;min-width:160px;">
        <div style="margin-bottom:28px;font-weight:700;color:#0c3d6c;">For NIYANSH PHARMA</div>
        <div style="border-top:1px solid #94a3b8;padding-top:4px;">Authorized Signatory</div>
      </div>
    </div>
  </div>
</body>
</html>`}function J(c){const d=W(c),i=window.open("","_blank");return i?(i.document.open(),i.document.write(d),i.document.close(),setTimeout(()=>{try{i.focus()}catch{}},300),!0):!1}export{J as o};
