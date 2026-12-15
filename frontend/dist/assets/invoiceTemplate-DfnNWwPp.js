function bt(s){const n=Math.round(Number(s)||0);if(n===0)return"Zero & Zero Only";const o=["","One","Two","Three","Four","Five","Six","Seven","Eight","Nine","Ten","Eleven","Twelve","Thirteen","Fourteen","Fifteen","Sixteen","Seventeen","Eighteen","Nineteen"],d=["","","Twenty","Thirty","Forty","Fifty","Sixty","Seventy","Eighty","Ninety"],i=a=>a<20?o[a]:d[Math.floor(a/10)]+(a%10?" "+o[a%10]:""),p=a=>a>=100?o[Math.floor(a/100)]+" Hundred"+(a%100?" "+i(a%100):""):i(a);let r="";const u=Math.floor(n/1e7),h=Math.floor(n%1e7/1e5),x=Math.floor(n%1e5/1e3),l=n%1e3;return u&&(r+=i(u)+" Crore "),h&&(r+=i(h)+" Lakh "),x&&(r+=i(x)+" Thousand "),l&&(r+=p(l)),r.trim()+" & Zero Only"}function gt(s){const n=String(s.getDate()).padStart(2,"0"),o=String(s.getMonth()+1).padStart(2,"0"),d=String(s.getFullYear()).slice(-2);return`${n}/${o}/${d}`}function ut(s){const n=String(s.getDate()).padStart(2,"0"),o=String(s.getMonth()+1).padStart(2,"0"),d=s.getFullYear(),i=String(s.getHours()).padStart(2,"0"),p=String(s.getMinutes()).padStart(2,"0"),r=String(s.getSeconds()).padStart(2,"0");return`${n}/${o}/${d} ${i}:${p}:${r}`}function ht(s){const n=String(s||"").replace(/\D/g,"");return n?n.length===10?`91${n}`:n.length===11&&n.startsWith("0")?`91${n.slice(1)}`:n.length>=11?n:"":""}function xt({invoiceNumber:s,invoiceDate:n,shopName:o="Retail Chemist Store",retailerMobile:d="N/A",retailerEmail:i="",address:p="",gstin:r="",drugLicense:u="",pan:h="",stateCode:x="",outstanding:l=null,billType:a="Credit",items:G=[],taxableSubtotal:k=0,totalGstAmount:D=0,grandTotal:C=0,paymentStatus:_="Pending",language:V="en"}){var Y;const f=s||`DB-T/${Date.now().toString().slice(-4)}`,z=n?new Date(n):new Date,H=Number.isNaN(z.getTime())?new Date:z,B=gt(H),X=ut(H),m=typeof window<"u"&&((Y=window.location)!=null&&Y.origin)?window.location.origin:"",tt=m?`${m}/logo-header.png`:"/logo-header.png",et=m?`${m}/kotak-upi-qr.jpg`:"/kotak-upi-qr.jpg",e=t=>String(t??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");let T=0,w=0,K=0,O=0;const v=new Map,nt=G.map((t,g)=>{const c=Number(t.boxes??t.quantity??t.totalUnits)||1,E=Number(t.bonusUnits??t.freeQty??t.fq)||0,W=Number(t.totalUnits)||c*(Number(t.unitsPerBox)||1),L=Number(t.unitPrice??t.rate??t.price)||0,N=Number(t.mrp)||0,Q=Number(t.discount??t.disc)||0,R=t.gstRate!==void 0&&t.gstRate!==null&&t.gstRate!==""?Number(t.gstRate):t.salesGst!==void 0&&t.salesGst!==null&&t.salesGst!==""?Number(t.salesGst):5,b=Number(t.lineSubtotal??t.itemTotal)||Math.round(W*L*(1-Q/100)*100)/100,Z=t.pricingMode==="mrp"&&N>0,rt=Z?Math.round(W*N*100)/100:0,I=Number(t.lineGst)||(Z?Math.round((rt-b)*100)/100:Math.round(b*R/100*100)/100);T+=c,w+=E,K+=b,O+=I;const M=Number.isFinite(R)?R:5,P=v.get(M)||{taxable:0,sgst:0,cgst:0},J=Math.round(I/2*100)/100;v.set(M,{taxable:P.taxable+b,sgst:P.sgst+J,cgst:P.cgst+(I-J)});const dt=String(t.company||t.manufacturer||t.mfg||"").trim().slice(0,8).toUpperCase(),lt=t.packing||(t.unitsPerBox?`${t.unitsPerBox}U`:""),pt=t.expiryDate||t.exp||"",ct=t.batchNumber||t.batchNo||t.batch||"";return`
        <tr>
          <td class="num">${g+1}</td>
          <td class="center">${e(t.hsnCode||"30049099")}</td>
          <td class="prod-name">${e(t.productName||t.name||"")}</td>
          <td>${e(lt)}</td>
          <td>${e(dt)}</td>
          <td class="num">${c.toFixed(1)}</td>
          <td class="num">${E.toFixed(1)}</td>
          <td class="num">${N>0?N.toFixed(2):"-"}</td>
          <td>${e(ct)}</td>
          <td class="center">${e(pt)}</td>
          <td class="num">${L.toFixed(2)}</td>
          <td class="num">${Q.toFixed(1)}</td>
          <td class="num">${b.toFixed(2)}</td>
          <td class="num">${M}</td>
          <td class="num">${b.toFixed(2)}</td>
        </tr>
      `}).join(""),y=Number(k)>0?Number(k):Math.round(K*100)/100,F=Number(D)>0?Number(D):Math.round(O*100)/100,$=Math.round(F/2*100)/100,A=Math.round((F-$)*100)/100,j=Number(C)>0?Number(C):y+F,S=Math.round(j),st=Math.round((S-j)*100)/100,ot=v.size>0?Array.from(v.entries()).map(([t,g])=>{const c=t/2;return`
            <tr>
              <td class="num">${g.taxable.toFixed(2)}</td>
              <td class="num">${c}</td>
              <td class="num">${c}</td>
              <td class="num">${g.sgst.toFixed(2)}</td>
              <td class="num">${g.cgst.toFixed(2)}</td>
              <td class="num">0.00</td>
              <td class="num">0.00</td>
            </tr>
          `}).join(""):`
        <tr>
          <td class="num">${y.toFixed(2)}</td>
          <td class="num">2.5</td>
          <td class="num">2.5</td>
          <td class="num">${$.toFixed(2)}</td>
          <td class="num">${A.toFixed(2)}</td>
          <td class="num">0.00</td>
          <td class="num">0.00</td>
        </tr>
      `,U=ht(d),q=["*NIYANSH PHARMA - GST Tax Invoice*",`Bill #: ${f}`,`Date: ${B}`,`To: ${o}`,`Items: ${G.length} | Qty: ${T.toFixed(1)}${w>0?` (+${w.toFixed(1)} Free)`:""}`,`Taxable: Rs.${y.toFixed(2)}`,`SGST: Rs.${$.toFixed(2)} | CGST: Rs.${A.toFixed(2)}`,`*Grand Total: Rs.${S.toFixed(2)}*`,"","UPI ID: 9909923130@kotak","KOTAK BANK | A/C: 99099 23130 | IFSC: KKBK0002805"],at=U?`https://wa.me/${U}?text=${encodeURIComponent(q.join(`
`))}`:`https://wa.me/?text=${encodeURIComponent(q.join(`
`))}`,it=a||(String(_).toLowerCase().includes("paid")?"Paid":"Credit");return`<!DOCTYPE html>
<html lang="${e(V)}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>NIYANSH PHARMA - GST Tax Invoice ${e(f)}</title>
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
      body { background: #ffffff; padding: 0; }
      .toolbar { display: none !important; }
      .sheet { border: 1.5px solid #000000; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span style="font-size:13px;font-weight:700;color:#334155;">NIYANSH PHARMA • GST Tax Invoice (${e(f)})</span>
    <div class="toolbar-actions">
      <button type="button" class="btn btn-print" onclick="window.print()">Print / Save PDF</button>
      <a class="btn btn-wa" href="${e(at)}" target="_blank" rel="noopener noreferrer">Send on WhatsApp</a>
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
            <span>${e(it)}</span>
          </div>
          <div class="bill-row">
            <span>Bill # ${e(f)}</span>
            <span>${e(B)}</span>
          </div>
        </div>
        <div class="logo-box">
          <img src="${e(tt)}" alt="NIYANSH PHARMA" onerror="this.style.display='none'" />
        </div>
      </div>

      <div class="header-right">
        <div class="to-top">
          <span>To,</span>
          <strong>Original / Duplicate</strong>
        </div>
        <div class="party-name">${e(o)}</div>
        ${p?`<div class="addr-line">${e(p)}</div>`:""}
        <div class="meta-row">Ph: ${e(d)}${r?` &nbsp;&nbsp; GSTIN: ${e(r)}`:" &nbsp;&nbsp; GSTIN:"}</div>
        ${i?`<div class="meta-row">Email: ${e(i)}</div>`:""}
        <div class="meta-row">D.L.NO: ${e(u||"")}</div>
        <div class="meta-row">PAN.. ${e(h||"")} &nbsp;&nbsp;&nbsp;&nbsp; State Code: ${e(x||"")}</div>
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
          ${nt}
        </tbody>
      </table>
    </div>

    <div class="table-subtotal-bar">
      <span>${e(X)}</span>
      <span class="num">${Math.round(T)} &nbsp;&nbsp; ${w.toFixed(2)}</span>
      <span></span>
      <span class="num">${y.toFixed(2)}</span>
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
            ${ot}
          </tbody>
        </table>

        <div class="words-upi-row">
          <div>
            <div style="font-weight:700;margin-bottom:8px;">
              Rupees: ${e(bt(S))}
            </div>
            <div style="font-weight:700;font-size:11px;">
              UPI ID: &nbsp;&nbsp; 9909923130@kotak
            </div>
          </div>
          <div class="upi-qr">
            <img src="${e(et)}" alt="UPI QR 9909923130@kotak" onerror="this.style.display='none'" />
          </div>
        </div>
      </div>

      <div class="bottom-right">
        <div class="totals-rows">
          <div class="tot-line"><span>SGST</span><span>${$.toFixed(2)}</span></div>
          <div class="tot-line"><span>CGST</span><span>${A.toFixed(2)}</span></div>
          <div class="tot-line"><span>Rounding Off</span><span>${st.toFixed(2)}</span></div>
          ${l!=null&&l!==""?`<div class="tot-line"><span><strong>Outstanding:</strong></span><span><strong>${Number(l).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2})}</strong></span></div>`:""}
        </div>
        <div class="grand-box">
          <span>Grand Total &nbsp;&nbsp; ₹</span>
          <span>${S.toFixed(2)}</span>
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
</html>`}function ft(s){const n=xt(s),o=window.open("","_blank");return o?(o.document.open(),o.document.write(n),o.document.close(),setTimeout(()=>{try{o.focus()}catch{}},300),!0):!1}export{ft as o};
