const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/jspdf.es.min-DvNxabQc.js","assets/index-IB3SWW-S.js","assets/vendor-ui-DX9eoai5.js","assets/vendor-core-BdEP95j5.js","assets/vendor-data-e_S14dKP.js","assets/vendor-icons-CJ-SD-DN.js","assets/vendor-charts-DlQ_CXo0.js","assets/index-Dv4DL99P.css"])))=>i.map(i=>d[i]);
import{_ as Dt}from"./index-IB3SWW-S.js";function Vt(n){const r=Math.round(Number(n)||0);if(r===0)return"Zero & Zero Only";const b=["","One","Two","Three","Four","Five","Six","Seven","Eight","Nine","Ten","Eleven","Twelve","Thirteen","Fourteen","Fifteen","Sixteen","Seventeen","Eighteen","Nineteen"],h=["","","Twenty","Thirty","Forty","Fifty","Sixty","Seventy","Eighty","Ninety"],g=d=>d<20?b[d]:h[Math.floor(d/10)]+(d%10?" "+b[d%10]:""),f=d=>d>=100?b[Math.floor(d/100)]+" Hundred"+(d%100?" "+g(d%100):""):g(d);let i="";const G=Math.floor(r/1e7),$=Math.floor(r%1e7/1e5),m=Math.floor(r%1e5/1e3),l=r%1e3;return G&&(i+=g(G)+" Crore "),$&&(i+=g($)+" Lakh "),m&&(i+=g(m)+" Thousand "),l&&(i+=f(l)),i.trim()+" & Zero Only"}function zt(n){const r=String(n.getDate()).padStart(2,"0"),b=String(n.getMonth()+1).padStart(2,"0"),h=String(n.getFullYear()).slice(-2);return`${r}/${b}/${h}`}function It(n){const r=String(n.getDate()).padStart(2,"0"),b=String(n.getMonth()+1).padStart(2,"0"),h=n.getFullYear(),g=String(n.getHours()).padStart(2,"0"),f=String(n.getMinutes()).padStart(2,"0"),i=String(n.getSeconds()).padStart(2,"0");return`${r}/${b}/${h} ${g}:${f}:${i}`}function oe(n){const r=String(n||"").replace(/\D/g,"");return r?r.length===10?`91${r}`:r.length===11&&r.startsWith("0")?`91${r.slice(1)}`:r.length>=11?r:"":""}function se({invoiceNumber:n,invoiceDate:r,shopName:b="Retail Chemist Store",retailerMobile:h="N/A",retailerEmail:g="",address:f="",gstin:i="",drugLicense:G="",pan:$="",stateCode:m="",outstanding:l=null,billType:d="Credit",items:S=[],taxableSubtotal:E=0,totalGstAmount:W=0,grandTotal:P=0,paymentStatus:M="Pending",orderStatus:a="",cancelledBy:ct="",cancelledByName:X="",cancelledAt:H="",cancellationReason:pt="",language:k="en"}){var Nt;const A=n||`DB-T/${Date.now().toString().slice(-4)}`,v=String(a||"").trim().toLowerCase()==="cancelled",B=String(X||ct||"").trim(),O=String(pt||"").trim(),j=H?new Date(H):null,J=j&&!Number.isNaN(j.getTime())?It(j):"",ut=[O?`Reason: ${O}`:"",B?`Cancelled By: ${B}`:"",J?`Date: ${J}`:""].filter(Boolean),gt=r?new Date(r):new Date,bt=Number.isNaN(gt.getTime())?new Date:gt,yt=zt(bt),ht=It(bt),Z=typeof window<"u"&&((Nt=window.location)!=null&&Nt.origin)?window.location.origin:"",$t=Z?`${Z}/logo-header.png`:"/logo-header.png",At=Z?`${Z}/kotak-upi-qr.jpg`:"/kotak-upi-qr.jpg",c=s=>String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");let xt=0,tt=0,t=0,o=0;const z=new Map,x=S.map((s,q)=>{const L=Number(s.boxes??s.quantity??s.totalUnits)||1,wt=Number(s.bonusUnits??s.freeQty??s.fq)||0,Tt=Number(s.totalUnits)||L*(Number(s.unitsPerBox)||1),u=Number(s.unitPrice??s.rate??s.price)||0,C=Number(s.mrp)||0,w=Number(s.discount??s.disc)||0,T=s.gstRate!==void 0&&s.gstRate!==null&&s.gstRate!==""?Number(s.gstRate):s.salesGst!==void 0&&s.salesGst!==null&&s.salesGst!==""?Number(s.salesGst):5,R=Number(s.lineSubtotal??s.itemTotal)||Math.round(Tt*u*(1-w/100)*100)/100,Ft=s.pricingMode==="mrp"&&C>0,Q=Ft?Math.round(Tt*C*100)/100:0,N=Number(s.lineGst)||(Ft?Math.round((Q-R)*100)/100:Math.round(R*T/100*100)/100);xt+=L,tt+=wt,t+=R,o+=N;const F=Number.isFinite(T)?T:5,at=z.get(F)||{taxable:0,sgst:0,cgst:0},U=Math.round(N/2*100)/100;z.set(F,{taxable:at.taxable+R,sgst:at.sgst+U,cgst:at.cgst+(N-U)});const rt=String(s.company||s.manufacturer||s.mfg||"").trim().slice(0,8).toUpperCase(),p=s.packing||(s.unitsPerBox?`${s.unitsPerBox}U`:""),Ct=s.expiryDate||s.exp||"",D=s.batchNumber||s.batchNo||s.batch||"";return`
        <tr>
          <td class="num">${q+1}</td>
          <td class="center">${c(s.hsnCode||"30049099")}</td>
          <td class="prod-name">${c(s.productName||s.name||"")}</td>
          <td>${c(p)}</td>
          <td>${c(rt)}</td>
          <td class="num">${L.toFixed(1)}</td>
          <td class="num">${wt.toFixed(1)}</td>
          <td class="num">${C>0?C.toFixed(2):"-"}</td>
          <td>${c(D)}</td>
          <td class="center">${c(Ct)}</td>
          <td class="num">${u.toFixed(2)}</td>
          <td class="num">${w.toFixed(1)}</td>
          <td class="num">${R.toFixed(2)}</td>
          <td class="num">${F}</td>
          <td class="num">${R.toFixed(2)}</td>
        </tr>
      `}).join(""),_=Number(E)>0?Number(E):Math.round(t*100)/100,mt=Number(W)>0?Number(W):Math.round(o*100)/100,K=Math.round(mt/2*100)/100,et=Math.round((mt-K)*100)/100,ft=Number(P)>0?Number(P):_+mt,Y=Math.round(ft),nt=Math.round((Y-ft)*100)/100,Gt=z.size>0?Array.from(z.entries()).map(([s,q])=>{const L=s/2;return`
            <tr>
              <td class="num">${q.taxable.toFixed(2)}</td>
              <td class="num">${L}</td>
              <td class="num">${L}</td>
              <td class="num">${q.sgst.toFixed(2)}</td>
              <td class="num">${q.cgst.toFixed(2)}</td>
              <td class="num">0.00</td>
              <td class="num">0.00</td>
            </tr>
          `}).join(""):`
        <tr>
          <td class="num">${_.toFixed(2)}</td>
          <td class="num">2.5</td>
          <td class="num">2.5</td>
          <td class="num">${K.toFixed(2)}</td>
          <td class="num">${et.toFixed(2)}</td>
          <td class="num">0.00</td>
          <td class="num">0.00</td>
        </tr>
      `,ot=oe(h),st=["*NIYANSH PHARMA - GST Tax Invoice*",`Bill #: ${A}`,`Date: ${yt}`,`To: ${b}`,`Items: ${S.length} | Qty: ${xt.toFixed(1)}${tt>0?` (+${tt.toFixed(1)} Free)`:""}`,`Taxable: Rs.${_.toFixed(2)}`,`SGST: Rs.${K.toFixed(2)} | CGST: Rs.${et.toFixed(2)}`,`*Grand Total: Rs.${Y.toFixed(2)}*`,"","UPI ID: 9909923130@kotak","KOTAK BANK | A/C: 99099 23130 | IFSC: KKBK0002805"],St=ot?`https://wa.me/${ot}?text=${encodeURIComponent(st.join(`
`))}`:`https://wa.me/?text=${encodeURIComponent(st.join(`
`))}`,vt=d||(String(M).toLowerCase().includes("paid")?"Paid":"Credit");return`<!DOCTYPE html>
<html lang="${c(k)}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>NIYANSH PHARMA - GST Tax Invoice ${c(A)}</title>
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
    <span style="font-size:13px;font-weight:700;color:#334155;">NIYANSH PHARMA • GST Tax Invoice (${c(A)})</span>
    <div class="toolbar-actions">
      <button type="button" class="btn btn-print" onclick="window.print()">Print / Save PDF</button>
      <a class="btn btn-wa" href="${c(St)}" target="_blank" rel="noopener noreferrer">Send on WhatsApp</a>
      <button type="button" class="btn btn-close" onclick="window.close()">Close</button>
    </div>
  </div>

  ${v?'<div class="cancelled-watermark">CANCELLED</div>':""}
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
            <span>${v?'<span class="cancelled-badge">CANCELLED INVOICE</span>':"GST Tax Invoice"}</span>
            <span>${c(v?"VOID":vt)}</span>
          </div>
          <div class="bill-row">
            <span>Bill # ${c(A)}</span>
            <span>${c(yt)}</span>
          </div>
        </div>
        <div class="logo-box">
          <img src="${c($t)}" alt="NIYANSH PHARMA" onerror="this.style.display='none'" />
        </div>
      </div>

      <div class="header-right">
        <div class="to-top">
          <span>To,</span>
          <strong>Original / Duplicate</strong>
        </div>
        <div class="party-name">${c(b)}</div>
        ${f?`<div class="addr-line">${c(f)}</div>`:""}
        <div class="meta-row">Ph: ${c(h)}${i?` &nbsp;&nbsp; GSTIN: ${c(i)}`:" &nbsp;&nbsp; GSTIN:"}</div>
        ${g?`<div class="meta-row">Email: ${c(g)}</div>`:""}
        <div class="meta-row">D.L.NO: ${c(G||"")}</div>
        <div class="meta-row">PAN.. ${c($||"")} &nbsp;&nbsp;&nbsp;&nbsp; State Code: ${c(m||"")}</div>
      </div>
    </div>
    ${v?`
    <div class="cancelled-strip">
      <span><strong>CANCELLED (NOT DISPATCHED)</strong></span>
      ${ut.length?`<span>${c(ut.join("  •  "))}</span>`:""}
    </div>`:""}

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
          ${x}
        </tbody>
      </table>
    </div>

    <div class="table-subtotal-bar">
      <span>${c(ht)}</span>
      <span class="num">${Math.round(xt)} &nbsp;&nbsp; ${tt.toFixed(2)}</span>
      <span></span>
      <span class="num">${_.toFixed(2)}</span>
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
            ${Gt}
          </tbody>
        </table>

        <div class="words-upi-row">
          <div>
            <div style="font-weight:700;margin-bottom:8px;">
              Rupees: ${c(Vt(Y))}
            </div>
            <div style="font-weight:700;font-size:11px;">
              UPI ID: &nbsp;&nbsp; 9909923130@kotak
            </div>
          </div>
          <div class="upi-qr">
            <img id="np-upi-qr" src="${c(At)}" alt="UPI QR 9909923130@kotak" onerror="this.style.display='none'" />
          </div>
        </div>
      </div>

      <div class="bottom-right">
        <div class="totals-rows">
          <div class="tot-line"><span>SGST</span><span>${K.toFixed(2)}</span></div>
          <div class="tot-line"><span>CGST</span><span>${et.toFixed(2)}</span></div>
          <div class="tot-line"><span>Rounding Off</span><span>${nt.toFixed(2)}</span></div>
          ${l!=null&&l!==""?`<div class="tot-line"><span><strong>Outstanding:</strong></span><span><strong>${Number(l).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2})}</strong></span></div>`:""}
        </div>
        <div class="grand-box">
          <span>Grand Total &nbsp;&nbsp; ₹</span>
          <span>${Y.toFixed(2)}</span>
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
</html>`}function ie(n){const r=se(n),b=(n==null?void 0:n.invoiceNumber)||`DB-T-${Date.now().toString().slice(-4)}`,h=Array.isArray(n==null?void 0:n.items)?n.items:[],g=Number(n==null?void 0:n.taxableSubtotal)||h.reduce((l,d)=>l+(Number(d.lineSubtotal??d.itemTotal)||0),0),f=Number(n==null?void 0:n.totalGstAmount)||h.reduce((l,d)=>l+(Number(d.lineGst)||0),0),i=Number(n==null?void 0:n.grandTotal)>0?Number(n.grandTotal):g+f,$=`upi://pay?pa=9909923130@kotak&pn=NIYANSH%20PHARMA&am=${Math.round(i).toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Bill ${b}`)}`,m=window.open("","_blank");if(m)return m.document.open(),m.document.write(r),m.document.close(),Dt(()=>import("./browser-BJzWpxwN.js").then(l=>l.b),[]).then(l=>(l.default||l).toDataURL($,{width:180,margin:1})).then(l=>{try{const d=m.document.getElementById("np-upi-qr");d&&l&&(d.src=l)}catch{}}).catch(()=>{}),setTimeout(()=>{try{m.focus()}catch{}},300),!0;try{const l=new Blob([r],{type:"text/html;charset=utf-8"}),d=URL.createObjectURL(l),S=document.createElement("a");return S.href=d,S.target="_blank",S.rel="noopener noreferrer",document.body.appendChild(S),S.click(),document.body.removeChild(S),setTimeout(()=>URL.revokeObjectURL(d),6e4),!0}catch{return!1}}function le(n){if(!n)return!1;const r=new Date,b=r.toISOString().split("T")[0],h=n.createdAt?new Date(n.createdAt):r,g=zt(Number.isNaN(h.getTime())?r:h),f=n.orderNumber||n.invoiceNumber||`DB-T-${Date.now().toString().slice(-4)}`,i=a=>`"${String(a??"").replace(/"/g,'""')}"`,G=['"NIYANSH PHARMA - GST TAX INVOICE"',`${i(`Bill #: ${f}`)},${i(`Date: ${g}`)},${i(`To: ${n.shopName||"Chemist Store"}`)},${i(`Ph: ${n.retailerMobile||"N/A"}`)},${i(`GSTIN: ${n.gstin||""}`)}`,'""'],$=["Sr.","HSN","Product","Pack","Mfg","Qty","FQ","MRP","Batch","Exp.","Rate","Disc","Taxable","GST%","Amount"],m=(n.items||[]).map((a,ct)=>{const X=Number(a.boxes??a.quantity??a.totalUnits)||1,H=Number(a.bonusUnits??a.freeQty??a.fq)||0,pt=Number(a.totalUnits)||X*(Number(a.unitsPerBox)||1),k=Number(a.unitPrice??a.rate??a.price)||0,A=Number(a.mrp)||0,v=Number(a.discount??a.disc)||0,B=a.gstRate!==void 0?Number(a.gstRate):a.salesGst!==void 0?Number(a.salesGst):5,O=Number(a.lineSubtotal??a.itemTotal)||Math.round(pt*k*(1-v/100)*100)/100,j=String(a.company||a.manufacturer||a.mfg||"").trim().slice(0,8).toUpperCase(),J=a.packing||(a.unitsPerBox?`${a.unitsPerBox}U`:"");return[ct+1,i(a.hsnCode||"30049099"),i(a.productName||a.name||""),i(J),i(j),X.toFixed(1),H.toFixed(1),A>0?A.toFixed(2):"-",i(a.batchNumber||a.batchNo||a.batch||""),i(a.expiryDate||a.exp||""),k.toFixed(2),v.toFixed(1),O.toFixed(2),B,O.toFixed(2)]}),l=Number(n.subTotal)||0,d=Number(n.gstAmount)||0,S=Math.round(Number(n.grandTotal)||l+d);m.push([]),m.push(['"SUMMARY"',i(`Bill #: ${f}`),i(n.shopName||"Chemist"),'""','""','""','""','""','""','""','""','""',i(`Taxable: ${l.toFixed(2)}`),i(`GST: ${d.toFixed(2)}`),i(`Grand Total: ${S.toFixed(2)}`)]);const E="\uFEFF"+[...G,$.join(","),...m.map(a=>Array.isArray(a)?a.join(","):"")].join(`
`),W=new Blob([E],{type:"text/csv;charset=utf-8;"}),P=URL.createObjectURL(W),M=document.createElement("a");return M.setAttribute("href",P),M.setAttribute("download",`Niyansh_Pharma_Invoice_${f}_${b}.csv`),document.body.appendChild(M),M.click(),document.body.removeChild(M),setTimeout(()=>URL.revokeObjectURL(P),1e4),!0}async function ae(n){try{const r=await fetch(n);if(!r.ok)return null;const b=await r.blob();return await new Promise(h=>{const g=new FileReader;g.onloadend=()=>h(g.result),g.onerror=()=>h(null),g.readAsDataURL(b)})}catch{return null}}async function de(n={}){var Et,Wt,Ht;const{invoiceNumber:r,invoiceDate:b,shopName:h="Retail Chemist Store",retailerMobile:g="N/A",address:f="",gstin:i="",drugLicense:G="",pan:$="",stateCode:m="",outstanding:l=null,billType:d="Credit",items:S=[],taxableSubtotal:E=0,totalGstAmount:W=0,grandTotal:P=0,paymentStatus:M="Pending",orderStatus:a="",cancelledBy:ct="",cancelledByName:X="",cancelledAt:H="",cancellationReason:pt=""}=n,k=String(a||"").trim().toLowerCase()==="cancelled",A=String(X||ct||"").trim(),v=String(pt||"").trim(),B=H?new Date(H):null,O=B&&!Number.isNaN(B.getTime())?It(B):"",j=["CANCELLED (NOT DISPATCHED)",v?`Reason: ${v}`:"",A?`By: ${A}`:"",O?`On: ${O}`:""].filter(Boolean),[{jsPDF:J},ut,gt]=await Promise.all([Dt(()=>import("./jspdf.es.min-DvNxabQc.js").then(e=>e.j),__vite__mapDeps([0,1,2,3,4,5,6,7])),Dt(()=>import("./jspdf.plugin.autotable-DYHf0IZ0.js"),[]),Dt(()=>import("./browser-BJzWpxwN.js").then(e=>e.b),[])]),bt=ut.default||ut,yt=gt.default||gt,ht=r||`DB-T-${Date.now().toString().slice(-4)}`,Z=String(ht).replace(/[^a-zA-Z0-9_-]/g,"_"),$t=b?new Date(b):new Date,At=Number.isNaN($t.getTime())?new Date:$t,c=zt(At),xt=It(At),tt=d||(String(M).toLowerCase().includes("paid")?"Paid":"Credit"),t=new J({orientation:"portrait",unit:"mm",format:"a4"}),o=8,z=t.internal.pageSize.getWidth(),x=z-o*2,_=typeof window<"u"&&((Et=window.location)!=null&&Et.origin)?window.location.origin:"",mt=_?`${_}/logo-header.png`:"/logo-header.png";let K=0,et=0,ft=0,Y=0;const nt=new Map,Gt=S.map((e,I)=>{const V=Number(e.boxes??e.quantity??e.totalUnits)||1,jt=Number(e.bonusUnits??e.freeQty??e.fq)||0,_t=Number(e.totalUnits)||V*(Number(e.unitsPerBox)||1),Kt=Number(e.unitPrice??e.rate??e.price)||0,Rt=Number(e.mrp)||0,Yt=Number(e.discount??e.disc)||0,Pt=e.gstRate!==void 0&&e.gstRate!==null&&e.gstRate!==""?Number(e.gstRate):e.salesGst!==void 0&&e.salesGst!==null&&e.salesGst!==""?Number(e.salesGst):5,dt=Number(e.lineSubtotal??e.itemTotal)||Math.round(_t*Kt*(1-Yt/100)*100)/100,qt=e.pricingMode==="mrp"&&Rt>0,te=qt?Math.round(_t*Rt*100)/100:0,kt=Number(e.lineGst)||(qt?Math.round((te-dt)*100)/100:Math.round(dt*Pt/100*100)/100);K+=V,et+=jt,ft+=dt,Y+=kt;const Bt=Number.isFinite(Pt)?Pt:5,Ot=nt.get(Bt)||{taxable:0,sgst:0,cgst:0},Qt=Math.round(kt/2*100)/100;nt.set(Bt,{taxable:Ot.taxable+dt,sgst:Ot.sgst+Qt,cgst:Ot.cgst+(kt-Qt)});const ee=String(e.company||e.manufacturer||e.mfg||"").trim().slice(0,7).toUpperCase(),ne=e.packing||(e.unitsPerBox?`${e.unitsPerBox}U`:"");return[String(I+1),String(e.hsnCode||"30049099"),String(e.productName||e.name||""),String(ne),ee,V.toFixed(1),jt.toFixed(1),Rt>0?Rt.toFixed(2):"-",String(e.batchNumber||e.batchNo||e.batch||""),String(e.expiryDate||e.exp||""),Kt.toFixed(2),Yt.toFixed(1),dt.toFixed(2),String(Bt),dt.toFixed(2)]}),ot=Number(E)>0?Number(E):Math.round(ft*100)/100,st=Number(W)>0?Number(W):Math.round(Y*100)/100,St=Math.round(st/2*100)/100,vt=Math.round((st-St)*100)/100,Nt=Number(P)>0?Number(P):ot+st,s=Math.round(Nt),q=Math.round((s-Nt)*100)/100,L=`upi://pay?pa=9909923130@kotak&pn=NIYANSH%20PHARMA&am=${s.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Bill ${ht}`)}`,[wt,Tt]=await Promise.all([ae(mt),yt.toDataURL(L,{width:160,margin:1}).catch(()=>null)]),u=o,C=30,w=73,T=46,R=x-w-T;t.setDrawColor(0),t.setLineWidth(.35),t.rect(o,u,x,C),t.line(o+w,u,o+w,u+C),t.line(o+w+T,u,o+w+T,u+C),t.setFont("times","bold"),t.setFontSize(9.5),t.text("NIYANSH PHARMA",o+2,u+4.2),t.setFont("times","normal"),t.setFontSize(7.2);const Ft=t.splitTextToSize("BLOCK NO.52B, FIRST FLOOR,PANCHAYAT NAGAR-RAM PARK MAIN ROAD,UNI. ROAD , RAJKOT",w-4);t.text(Ft,o+2,u+7.8);const Q=u+7.8+Ft.length*3;t.setFont("times","bold"),t.text("Ph. : 9909923770, 9909923130",o+2,Q+.5),t.setFont("times","normal"),t.text("D.L.No.:20B, 264618, 21B, 264619",o+2,Q+3.8),t.text("GSTIN: 24BVXPP6108F2Z7",o+2,Q+7),t.text("PAN No.BVXPP6108F",o+2,Q+10.2),t.text("FSSAI NO.20726030000567",o+2,Q+13.4);const N=o+w;if(t.setFont("times","bold"),k?(t.setFillColor(220,38,38),t.rect(N+2,u+1.4,29,4.4,"F"),t.setTextColor(255,255,255),t.setFontSize(6.8),t.text("CANCELLED INVOICE",N+16.5,u+4.4,{align:"center"}),t.setTextColor(220,38,38),t.setFontSize(7.8),t.text("VOID",N+T-2,u+4.4,{align:"right"}),t.setTextColor(0,0,0)):(t.setFontSize(8.5),t.text("GST Tax Invoice",N+2,u+4.2),t.text(String(tt),N+T-2,u+4.2,{align:"right"})),t.setFontSize(7.6),t.text(`Bill # ${ht}`,N+2,u+8),t.text(c,N+T-2,u+8,{align:"right"}),wt)try{t.addImage(wt,"PNG",N+7,u+10.5,32,16)}catch{}const F=o+w+T;t.setFont("times","normal"),t.setFontSize(7.5),t.text("To,",F+2,u+4.2),t.setFont("times","bold"),t.text("Original / Duplicate",F+R-2,u+4.2,{align:"right"}),t.setFontSize(8.8);const at=t.splitTextToSize(String(h).toUpperCase(),R-4);t.text(at,F+2,u+8.2),t.setFont("times","normal"),t.setFontSize(7.2);let U=u+8.2+at.length*3.4;if(f){const e=t.splitTextToSize(String(f),R-4);t.text(e.slice(0,2),F+2,U),U+=Math.min(2,e.length)*3.1}t.text(`Ph: ${g}   GSTIN: ${i||""}`,F+2,U+1.5),t.text(`D.L.NO: ${G||""}`,F+2,U+4.8),t.text(`PAN.. ${$||""}   State Code: ${m||""}`,F+2,U+8.1);let rt=u+C;if(k){const e=t.splitTextToSize(j.join("  •  "),x-4),I=Math.max(6,e.length*3.4+2.6);t.setFillColor(254,242,242),t.setDrawColor(220,38,38),t.setLineWidth(.35),t.rect(o,rt,x,I,"FD"),t.setTextColor(153,27,27),t.setFont("helvetica","bold"),t.setFontSize(7),t.text(e,o+2,rt+4.1),t.setTextColor(0,0,0),t.setDrawColor(0),rt+=I}bt(t,{startY:rt,margin:{left:o,right:o},tableWidth:x,head:[["Sr.","HSN","Product","Pack","Mfg","Qty","FQ","MRP","Batch","Exp.","Rate","Disc","Taxable","GST%","Amount"]],body:Gt,theme:"grid",styles:{font:"times",fontSize:6.8,cellPadding:1.1,textColor:[0,0,0],lineColor:[0,0,0],lineWidth:.15,overflow:"linebreak"},headStyles:{fillColor:[255,255,255],textColor:[0,0,0],fontStyle:"bold",lineWidth:.25},columnStyles:{0:{halign:"right",cellWidth:6.5},1:{halign:"center",cellWidth:13},2:{halign:"left",cellWidth:37},3:{halign:"left",cellWidth:12},4:{halign:"left",cellWidth:10},5:{halign:"right",cellWidth:8.5},6:{halign:"right",cellWidth:7.5},7:{halign:"right",cellWidth:11.5},8:{halign:"left",cellWidth:15},9:{halign:"center",cellWidth:9.5},10:{halign:"right",cellWidth:11.5},11:{halign:"right",cellWidth:7.5},12:{halign:"right",cellWidth:14.5},13:{halign:"right",cellWidth:8},14:{halign:"right",cellWidth:22}}});let p=((Wt=t.lastAutoTable)==null?void 0:Wt.finalY)||u+C+20;p>230&&(t.addPage(),p=o);const Ct=5.5;t.setDrawColor(0),t.setLineWidth(.3),t.rect(o,p,x,Ct),t.setFont("times","normal"),t.setFontSize(7.5),t.text(xt,o+2,p+3.8),t.text(`${Math.round(K)}   ${et.toFixed(2)}`,o+96,p+3.8,{align:"right"}),t.text(ot.toFixed(2),o+x-2,p+3.8,{align:"right"}),p+=Ct;const D=122,Xt=x-D,Jt=nt.size>0?Array.from(nt.entries()).map(([e,I])=>[I.taxable.toFixed(2),String(e/2),String(e/2),I.sgst.toFixed(2),I.cgst.toFixed(2),"0.00","0.00"]):[[ot.toFixed(2),"2.5","2.5",St.toFixed(2),vt.toFixed(2),"0.00","0.00"]];bt(t,{startY:p,margin:{left:o,right:z-(o+D)},tableWidth:D,head:[["Taxable","SGST%","CGST%","SGST","CGST","IGST%","IGST"]],body:Jt,theme:"grid",styles:{font:"times",fontSize:7.2,cellPadding:1.2,halign:"right",textColor:[0,0,0],lineColor:[0,0,0],lineWidth:.2},headStyles:{fillColor:[226,232,240],textColor:[0,0,0],fontStyle:"bold"}});const Lt=((Ht=t.lastAutoTable)==null?void 0:Ht.finalY)||p+12,it=Math.max(36,Lt-p+24);t.rect(o,p,x,it),t.line(o+D,p,o+D,p+it),t.setFont("times","bold"),t.setFontSize(7.5);const Zt=t.splitTextToSize(`Rupees: ${Vt(s)}`,D-30);if(t.text(Zt,o+2,Lt+5),t.text("UPI ID:    9909923130@kotak",o+2,p+it-4),Tt)try{t.addImage(Tt,"PNG",o+D-24,p+it-23,21,21)}catch{}const lt=o+D;t.setFont("times","normal"),t.setFontSize(8);let y=p+4.5;t.text("SGST",lt+3,y),t.text(St.toFixed(2),o+x-3,y,{align:"right"}),y+=4.5,t.text("CGST",lt+3,y),t.text(vt.toFixed(2),o+x-3,y,{align:"right"}),y+=4.5,t.text("Rounding Off",lt+3,y),t.text(q.toFixed(2),o+x-3,y,{align:"right"}),l!=null&&l!==""&&(y+=4.5,t.setFont("times","bold"),t.text("Outstanding:",lt+3,y),t.text(Number(l).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2}),o+x-3,y,{align:"right"}));const Ut=9,Mt=p+it-Ut;if(t.setFillColor(226,232,240),t.rect(lt,Mt,Xt,Ut,"FD"),t.setFont("times","bold"),t.setFontSize(10.5),t.text("Grand Total   Rs.",lt+3,Mt+6),t.text(s.toFixed(2),o+x-3,Mt+6,{align:"right"}),p+=it,t.setFont("times","bold"),t.setFontSize(7.5),t.text("KOTAK BANK   AC no.99099 23130   IFSC CODE : KKBK0002805",o+2,p+4.5),t.text("For, NIYANSH PHARMA",o+x-2,p+4.5,{align:"right"}),t.setFont("times","normal"),t.setFontSize(7.2),t.text("Subject to RAJKOT Jurisdiction",o+2,p+13.5),t.text("E & O.E.",o+52,p+13.5),t.text("18% Interest P.a. Will be Charges after due date",o+74,p+13.5),t.setFont("times","bold"),t.text("Page 1 of 1",o+144,p+13.5),t.text("Authorized Signatory",o+x-2,p+13.5,{align:"right"}),k){const e=typeof t.getNumberOfPages=="function"?t.getNumberOfPages():1,I=t.internal.pageSize.getHeight();for(let V=1;V<=e;V+=1)t.setPage(V),t.saveGraphicsState(),typeof t.GState=="function"?(t.setGState(new t.GState({opacity:.16})),t.setTextColor(220,38,38)):t.setTextColor(240,196,196),t.setFont("helvetica","bold"),t.setFontSize(66),t.text("CANCELLED",z/2+8,I/2+22,{align:"center",angle:30}),t.restoreGraphicsState()}return t.save(`Niyansh_Pharma_Invoice_${Z}.pdf`),!0}export{le as a,de as d,ie as o};
