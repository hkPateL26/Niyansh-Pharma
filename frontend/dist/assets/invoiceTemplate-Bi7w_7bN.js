function ut(n){const s=Math.round(Number(n)||0);if(s===0)return"Zero & Zero Only";const i=["","One","Two","Three","Four","Five","Six","Seven","Eight","Nine","Ten","Eleven","Twelve","Thirteen","Fourteen","Fifteen","Sixteen","Seventeen","Eighteen","Nineteen"],l=["","","Twenty","Thirty","Forty","Fifty","Sixty","Seventy","Eighty","Ninety"],c=d=>d<20?i[d]:l[Math.floor(d/10)]+(d%10?" "+i[d%10]:""),r=d=>d>=100?i[Math.floor(d/100)]+" Hundred"+(d%100?" "+c(d%100):""):c(d);let a="";const g=Math.floor(s/1e7),x=Math.floor(s%1e7/1e5),b=Math.floor(s%1e5/1e3),p=s%1e3;return g&&(a+=c(g)+" Crore "),x&&(a+=c(x)+" Lakh "),b&&(a+=c(b)+" Thousand "),p&&(a+=r(p)),a.trim()+" & Zero Only"}function nt(n){const s=String(n.getDate()).padStart(2,"0"),i=String(n.getMonth()+1).padStart(2,"0"),l=String(n.getFullYear()).slice(-2);return`${s}/${i}/${l}`}function ht(n){const s=String(n.getDate()).padStart(2,"0"),i=String(n.getMonth()+1).padStart(2,"0"),l=n.getFullYear(),c=String(n.getHours()).padStart(2,"0"),r=String(n.getMinutes()).padStart(2,"0"),a=String(n.getSeconds()).padStart(2,"0");return`${s}/${i}/${l} ${c}:${r}:${a}`}function gt(n){const s=String(n||"").replace(/\D/g,"");return s?s.length===10?`91${s}`:s.length===11&&s.startsWith("0")?`91${s.slice(1)}`:s.length>=11?s:"":""}function xt({invoiceNumber:n,invoiceDate:s,shopName:i="Retail Chemist Store",retailerMobile:l="N/A",retailerEmail:c="",address:r="",gstin:a="",drugLicense:g="",pan:x="",stateCode:b="",outstanding:p=null,billType:d="Credit",items:T=[],taxableSubtotal:F=0,totalGstAmount:A=0,grandTotal:y=0,paymentStatus:u="Pending",language:e="en"}){var _;const f=n||`DB-T/${Date.now().toString().slice(-4)}`,$=s?new Date(s):new Date,R=Number.isNaN($.getTime())?new Date:$,P=nt(R),I=ht(R),h=typeof window<"u"&&((_=window.location)!=null&&_.origin)?window.location.origin:"",M=h?`${h}/logo-header.png`:"/logo-header.png",B=h?`${h}/kotak-upi-qr.jpg`:"/kotak-upi-qr.jpg",o=t=>String(t??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");let S=0,m=0,q=0,E=0;const k=new Map,st=T.map((t,N)=>{const w=Number(t.boxes??t.quantity??t.totalUnits)||1,Z=Number(t.bonusUnits??t.freeQty??t.fq)||0,J=Number(t.totalUnits)||w*(Number(t.unitsPerBox)||1),V=Number(t.unitPrice??t.rate??t.price)||0,U=Number(t.mrp)||0,X=Number(t.discount??t.disc)||0,H=t.gstRate!==void 0&&t.gstRate!==null&&t.gstRate!==""?Number(t.gstRate):t.salesGst!==void 0&&t.salesGst!==null&&t.salesGst!==""?Number(t.salesGst):5,v=Number(t.lineSubtotal??t.itemTotal)||Math.round(J*V*(1-X/100)*100)/100,tt=t.pricingMode==="mrp"&&U>0,dt=tt?Math.round(J*U*100)/100:0,z=Number(t.lineGst)||(tt?Math.round((dt-v)*100)/100:Math.round(v*H/100*100)/100);S+=w,m+=Z,q+=v,E+=z;const K=Number.isFinite(H)?H:5,L=k.get(K)||{taxable:0,sgst:0,cgst:0},et=Math.round(z/2*100)/100;k.set(K,{taxable:L.taxable+v,sgst:L.sgst+et,cgst:L.cgst+(z-et)});const lt=String(t.company||t.manufacturer||t.mfg||"").trim().slice(0,8).toUpperCase(),ct=t.packing||(t.unitsPerBox?`${t.unitsPerBox}U`:""),pt=t.expiryDate||t.exp||"",bt=t.batchNumber||t.batchNo||t.batch||"";return`
        <tr>
          <td class="num">${N+1}</td>
          <td class="center">${o(t.hsnCode||"30049099")}</td>
          <td class="prod-name">${o(t.productName||t.name||"")}</td>
          <td>${o(ct)}</td>
          <td>${o(lt)}</td>
          <td class="num">${w.toFixed(1)}</td>
          <td class="num">${Z.toFixed(1)}</td>
          <td class="num">${U>0?U.toFixed(2):"-"}</td>
          <td>${o(bt)}</td>
          <td class="center">${o(pt)}</td>
          <td class="num">${V.toFixed(2)}</td>
          <td class="num">${X.toFixed(1)}</td>
          <td class="num">${v.toFixed(2)}</td>
          <td class="num">${K}</td>
          <td class="num">${v.toFixed(2)}</td>
        </tr>
      `}).join(""),G=Number(F)>0?Number(F):Math.round(q*100)/100,O=Number(A)>0?Number(A):Math.round(E*100)/100,D=Math.round(O/2*100)/100,j=Math.round((O-D)*100)/100,Y=Number(y)>0?Number(y):G+O,C=Math.round(Y),ot=Math.round((C-Y)*100)/100,at=k.size>0?Array.from(k.entries()).map(([t,N])=>{const w=t/2;return`
            <tr>
              <td class="num">${N.taxable.toFixed(2)}</td>
              <td class="num">${w}</td>
              <td class="num">${w}</td>
              <td class="num">${N.sgst.toFixed(2)}</td>
              <td class="num">${N.cgst.toFixed(2)}</td>
              <td class="num">0.00</td>
              <td class="num">0.00</td>
            </tr>
          `}).join(""):`
        <tr>
          <td class="num">${G.toFixed(2)}</td>
          <td class="num">2.5</td>
          <td class="num">2.5</td>
          <td class="num">${D.toFixed(2)}</td>
          <td class="num">${j.toFixed(2)}</td>
          <td class="num">0.00</td>
          <td class="num">0.00</td>
        </tr>
      `,W=gt(l),Q=["*NIYANSH PHARMA - GST Tax Invoice*",`Bill #: ${f}`,`Date: ${P}`,`To: ${i}`,`Items: ${T.length} | Qty: ${S.toFixed(1)}${m>0?` (+${m.toFixed(1)} Free)`:""}`,`Taxable: Rs.${G.toFixed(2)}`,`SGST: Rs.${D.toFixed(2)} | CGST: Rs.${j.toFixed(2)}`,`*Grand Total: Rs.${C.toFixed(2)}*`,"","UPI ID: 9909923130@kotak","KOTAK BANK | A/C: 99099 23130 | IFSC: KKBK0002805"],it=W?`https://wa.me/${W}?text=${encodeURIComponent(Q.join(`
`))}`:`https://wa.me/?text=${encodeURIComponent(Q.join(`
`))}`,rt=d||(String(u).toLowerCase().includes("paid")?"Paid":"Credit");return`<!DOCTYPE html>
<html lang="${o(e)}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>NIYANSH PHARMA - GST Tax Invoice ${o(f)}</title>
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
    <span style="font-size:13px;font-weight:700;color:#334155;">NIYANSH PHARMA • GST Tax Invoice (${o(f)})</span>
    <div class="toolbar-actions">
      <button type="button" class="btn btn-print" onclick="window.print()">Print / Save PDF</button>
      <a class="btn btn-wa" href="${o(it)}" target="_blank" rel="noopener noreferrer">Send on WhatsApp</a>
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
            <span>${o(rt)}</span>
          </div>
          <div class="bill-row">
            <span>Bill # ${o(f)}</span>
            <span>${o(P)}</span>
          </div>
        </div>
        <div class="logo-box">
          <img src="${o(M)}" alt="NIYANSH PHARMA" onerror="this.style.display='none'" />
        </div>
      </div>

      <div class="header-right">
        <div class="to-top">
          <span>To,</span>
          <strong>Original / Duplicate</strong>
        </div>
        <div class="party-name">${o(i)}</div>
        ${r?`<div class="addr-line">${o(r)}</div>`:""}
        <div class="meta-row">Ph: ${o(l)}${a?` &nbsp;&nbsp; GSTIN: ${o(a)}`:" &nbsp;&nbsp; GSTIN:"}</div>
        ${c?`<div class="meta-row">Email: ${o(c)}</div>`:""}
        <div class="meta-row">D.L.NO: ${o(g||"")}</div>
        <div class="meta-row">PAN.. ${o(x||"")} &nbsp;&nbsp;&nbsp;&nbsp; State Code: ${o(b||"")}</div>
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
          ${st}
        </tbody>
      </table>
    </div>

    <div class="table-subtotal-bar">
      <span>${o(I)}</span>
      <span class="num">${Math.round(S)} &nbsp;&nbsp; ${m.toFixed(2)}</span>
      <span></span>
      <span class="num">${G.toFixed(2)}</span>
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
            ${at}
          </tbody>
        </table>

        <div class="words-upi-row">
          <div>
            <div style="font-weight:700;margin-bottom:8px;">
              Rupees: ${o(ut(C))}
            </div>
            <div style="font-weight:700;font-size:11px;">
              UPI ID: &nbsp;&nbsp; 9909923130@kotak
            </div>
          </div>
          <div class="upi-qr">
            <img src="${o(B)}" alt="UPI QR 9909923130@kotak" onerror="this.style.display='none'" />
          </div>
        </div>
      </div>

      <div class="bottom-right">
        <div class="totals-rows">
          <div class="tot-line"><span>SGST</span><span>${D.toFixed(2)}</span></div>
          <div class="tot-line"><span>CGST</span><span>${j.toFixed(2)}</span></div>
          <div class="tot-line"><span>Rounding Off</span><span>${ot.toFixed(2)}</span></div>
          ${p!=null&&p!==""?`<div class="tot-line"><span><strong>Outstanding:</strong></span><span><strong>${Number(p).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2})}</strong></span></div>`:""}
        </div>
        <div class="grand-box">
          <span>Grand Total &nbsp;&nbsp; ₹</span>
          <span>${C.toFixed(2)}</span>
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
</html>`}function ft(n){const s=xt(n),i=window.open("","_blank");if(i)return i.document.open(),i.document.write(s),i.document.close(),setTimeout(()=>{try{i.focus()}catch{}},300),!0;try{const l=new Blob([s],{type:"text/html;charset=utf-8"}),c=URL.createObjectURL(l),r=document.createElement("a");return r.href=c,r.target="_blank",r.rel="noopener noreferrer",document.body.appendChild(r),r.click(),document.body.removeChild(r),setTimeout(()=>URL.revokeObjectURL(c),6e4),!0}catch{return!1}}function mt(n){if(!n)return!1;const s=new Date,i=s.toISOString().split("T")[0],l=n.createdAt?new Date(n.createdAt):s,c=nt(Number.isNaN(l.getTime())?s:l),r=n.orderNumber||n.invoiceNumber||`DB-T-${Date.now().toString().slice(-4)}`,a=e=>`"${String(e??"").replace(/"/g,'""')}"`,g=['"NIYANSH PHARMA - GST TAX INVOICE"',`${a(`Bill #: ${r}`)},${a(`Date: ${c}`)},${a(`To: ${n.shopName||"Chemist Store"}`)},${a(`Ph: ${n.retailerMobile||"N/A"}`)},${a(`GSTIN: ${n.gstin||""}`)}`,'""'],x=["Sr.","HSN","Product","Pack","Mfg","Qty","FQ","MRP","Batch","Exp.","Rate","Disc","Taxable","GST%","Amount"],b=(n.items||[]).map((e,f)=>{const $=Number(e.boxes??e.quantity??e.totalUnits)||1,R=Number(e.bonusUnits??e.freeQty??e.fq)||0,P=Number(e.totalUnits)||$*(Number(e.unitsPerBox)||1),I=Number(e.unitPrice??e.rate??e.price)||0,h=Number(e.mrp)||0,M=Number(e.discount??e.disc)||0,B=e.gstRate!==void 0?Number(e.gstRate):e.salesGst!==void 0?Number(e.salesGst):5,o=Number(e.lineSubtotal??e.itemTotal)||Math.round(P*I*(1-M/100)*100)/100,S=String(e.company||e.manufacturer||e.mfg||"").trim().slice(0,8).toUpperCase(),m=e.packing||(e.unitsPerBox?`${e.unitsPerBox}U`:"");return[f+1,a(e.hsnCode||"30049099"),a(e.productName||e.name||""),a(m),a(S),$.toFixed(1),R.toFixed(1),h>0?h.toFixed(2):"-",a(e.batchNumber||e.batchNo||e.batch||""),a(e.expiryDate||e.exp||""),I.toFixed(2),M.toFixed(1),o.toFixed(2),B,o.toFixed(2)]}),p=Number(n.subTotal)||0,d=Number(n.gstAmount)||0,T=Math.round(Number(n.grandTotal)||p+d);b.push([]),b.push(['"SUMMARY"',a(`Bill #: ${r}`),a(n.shopName||"Chemist"),'""','""','""','""','""','""','""','""','""',a(`Taxable: ${p.toFixed(2)}`),a(`GST: ${d.toFixed(2)}`),a(`Grand Total: ${T.toFixed(2)}`)]);const F="\uFEFF"+[...g,x.join(","),...b.map(e=>Array.isArray(e)?e.join(","):"")].join(`
`),A=new Blob([F],{type:"text/csv;charset=utf-8;"}),y=URL.createObjectURL(A),u=document.createElement("a");return u.setAttribute("href",y),u.setAttribute("download",`Niyansh_Pharma_Invoice_${r}_${i}.csv`),document.body.appendChild(u),u.click(),document.body.removeChild(u),setTimeout(()=>URL.revokeObjectURL(y),1e4),!0}export{mt as d,ft as o};
