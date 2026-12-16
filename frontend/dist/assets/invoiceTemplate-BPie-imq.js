const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/jspdf.es.min-BK6FtK09.js","assets/index-vOfDjVHx.js","assets/vendor-ui-D04OucRd.js","assets/vendor-core-BdEP95j5.js","assets/vendor-data-BZjNDWUT.js","assets/vendor-icons-DGCDBEBY.js","assets/vendor-charts-DlQ_CXo0.js","assets/index-Dv4DL99P.css"])))=>i.map(i=>d[i]);
import{_ as mt}from"./index-vOfDjVHx.js";function Ut(e){const r=Math.round(Number(e)||0);if(r===0)return"Zero & Zero Only";const b=["","One","Two","Three","Four","Five","Six","Seven","Eight","Nine","Ten","Eleven","Twelve","Thirteen","Fourteen","Fifteen","Sixteen","Seventeen","Eighteen","Nineteen"],h=["","","Twenty","Thirty","Forty","Fifty","Sixty","Seventy","Eighty","Ninety"],g=d=>d<20?b[d]:h[Math.floor(d/10)]+(d%10?" "+b[d%10]:""),f=d=>d>=100?b[Math.floor(d/100)]+" Hundred"+(d%100?" "+g(d%100):""):g(d);let i="";const R=Math.floor(r/1e7),F=Math.floor(r%1e7/1e5),x=Math.floor(r%1e5/1e3),l=r%1e3;return R&&(i+=g(R)+" Crore "),F&&(i+=g(F)+" Lakh "),x&&(i+=g(x)+" Thousand "),l&&(i+=f(l)),i.trim()+" & Zero Only"}function At(e){const r=String(e.getDate()).padStart(2,"0"),b=String(e.getMonth()+1).padStart(2,"0"),h=String(e.getFullYear()).slice(-2);return`${r}/${b}/${h}`}function zt(e){const r=String(e.getDate()).padStart(2,"0"),b=String(e.getMonth()+1).padStart(2,"0"),h=e.getFullYear(),g=String(e.getHours()).padStart(2,"0"),f=String(e.getMinutes()).padStart(2,"0"),i=String(e.getSeconds()).padStart(2,"0");return`${r}/${b}/${h} ${g}:${f}:${i}`}function Kt(e){const r=String(e||"").replace(/\D/g,"");return r?r.length===10?`91${r}`:r.length===11&&r.startsWith("0")?`91${r.slice(1)}`:r.length>=11?r:"":""}function jt({invoiceNumber:e,invoiceDate:r,shopName:b="Retail Chemist Store",retailerMobile:h="N/A",retailerEmail:g="",address:f="",gstin:i="",drugLicense:R="",pan:F="",stateCode:x="",outstanding:l=null,billType:d="Credit",items:S=[],taxableSubtotal:z=0,totalGstAmount:W=0,grandTotal:C=0,paymentStatus:I="Pending",language:a="en"}){var dt;const G=e||`DB-T/${Date.now().toString().slice(-4)}`,P=r?new Date(r):new Date,_=Number.isNaN(P.getTime())?new Date:P,V=At(_),B=zt(_),D=typeof window<"u"&&((dt=window.location)!=null&&dt.origin)?window.location.origin:"",H=D?`${D}/logo-header.png`:"/logo-header.png",X=D?`${D}/kotak-upi-qr.jpg`:"/kotak-upi-qr.jpg",c=o=>String(o??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");let L=0,k=0,t=0,s=0;const E=new Map,m=S.map((o,q)=>{const O=Number(o.boxes??o.quantity??o.totalUnits)||1,ct=Number(o.bonusUnits??o.freeQty??o.fq)||0,pt=Number(o.totalUnits)||O*(Number(o.unitsPerBox)||1),u=Number(o.unitPrice??o.rate??o.price)||0,$=Number(o.mrp)||0,N=Number(o.discount??o.disc)||0,y=o.gstRate!==void 0&&o.gstRate!==null&&o.gstRate!==""?Number(o.gstRate):o.salesGst!==void 0&&o.salesGst!==null&&o.salesGst!==""?Number(o.salesGst):5,A=Number(o.lineSubtotal??o.itemTotal)||Math.round(pt*u*(1-N/100)*100)/100,ut=o.pricingMode==="mrp"&&$>0,Q=ut?Math.round(pt*$*100)/100:0,M=Number(o.lineGst)||(ut?Math.round((Q-A)*100)/100:Math.round(A*y/100*100)/100);L+=O,k+=ct,t+=A,s+=M;const w=Number.isFinite(y)?y:5,nt=E.get(w)||{taxable:0,sgst:0,cgst:0},U=Math.round(M/2*100)/100;E.set(w,{taxable:nt.taxable+A,sgst:nt.sgst+U,cgst:nt.cgst+(M-U)});const p=String(o.company||o.manufacturer||o.mfg||"").trim().slice(0,8).toUpperCase(),ht=o.packing||(o.unitsPerBox?`${o.unitsPerBox}U`:""),v=o.expiryDate||o.exp||"",St=o.batchNumber||o.batchNo||o.batch||"";return`
        <tr>
          <td class="num">${q+1}</td>
          <td class="center">${c(o.hsnCode||"30049099")}</td>
          <td class="prod-name">${c(o.productName||o.name||"")}</td>
          <td>${c(ht)}</td>
          <td>${c(p)}</td>
          <td class="num">${O.toFixed(1)}</td>
          <td class="num">${ct.toFixed(1)}</td>
          <td class="num">${$>0?$.toFixed(2):"-"}</td>
          <td>${c(St)}</td>
          <td class="center">${c(v)}</td>
          <td class="num">${u.toFixed(2)}</td>
          <td class="num">${N.toFixed(1)}</td>
          <td class="num">${A.toFixed(2)}</td>
          <td class="num">${w}</td>
          <td class="num">${A.toFixed(2)}</td>
        </tr>
      `}).join(""),K=Number(z)>0?Number(z):Math.round(t*100)/100,rt=Number(W)>0?Number(W):Math.round(s*100)/100,j=Math.round(rt/2*100)/100,J=Math.round((rt-j)*100)/100,it=Number(C)>0?Number(C):K+rt,Y=Math.round(it),Z=Math.round((Y-it)*100)/100,ft=E.size>0?Array.from(E.entries()).map(([o,q])=>{const O=o/2;return`
            <tr>
              <td class="num">${q.taxable.toFixed(2)}</td>
              <td class="num">${O}</td>
              <td class="num">${O}</td>
              <td class="num">${q.sgst.toFixed(2)}</td>
              <td class="num">${q.cgst.toFixed(2)}</td>
              <td class="num">0.00</td>
              <td class="num">0.00</td>
            </tr>
          `}).join(""):`
        <tr>
          <td class="num">${K.toFixed(2)}</td>
          <td class="num">2.5</td>
          <td class="num">2.5</td>
          <td class="num">${j.toFixed(2)}</td>
          <td class="num">${J.toFixed(2)}</td>
          <td class="num">0.00</td>
          <td class="num">0.00</td>
        </tr>
      `,tt=Kt(h),et=["*NIYANSH PHARMA - GST Tax Invoice*",`Bill #: ${G}`,`Date: ${V}`,`To: ${b}`,`Items: ${S.length} | Qty: ${L.toFixed(1)}${k>0?` (+${k.toFixed(1)} Free)`:""}`,`Taxable: Rs.${K.toFixed(2)}`,`SGST: Rs.${j.toFixed(2)} | CGST: Rs.${J.toFixed(2)}`,`*Grand Total: Rs.${Y.toFixed(2)}*`,"","UPI ID: 9909923130@kotak","KOTAK BANK | A/C: 99099 23130 | IFSC: KKBK0002805"],lt=tt?`https://wa.me/${tt}?text=${encodeURIComponent(et.join(`
`))}`:`https://wa.me/?text=${encodeURIComponent(et.join(`
`))}`,bt=d||(String(I).toLowerCase().includes("paid")?"Paid":"Credit");return`<!DOCTYPE html>
<html lang="${c(a)}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>NIYANSH PHARMA - GST Tax Invoice ${c(G)}</title>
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
    <span style="font-size:13px;font-weight:700;color:#334155;">NIYANSH PHARMA • GST Tax Invoice (${c(G)})</span>
    <div class="toolbar-actions">
      <button type="button" class="btn btn-print" onclick="window.print()">Print / Save PDF</button>
      <a class="btn btn-wa" href="${c(lt)}" target="_blank" rel="noopener noreferrer">Send on WhatsApp</a>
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
            <span>${c(bt)}</span>
          </div>
          <div class="bill-row">
            <span>Bill # ${c(G)}</span>
            <span>${c(V)}</span>
          </div>
        </div>
        <div class="logo-box">
          <img src="${c(H)}" alt="NIYANSH PHARMA" onerror="this.style.display='none'" />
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
        <div class="meta-row">D.L.NO: ${c(R||"")}</div>
        <div class="meta-row">PAN.. ${c(F||"")} &nbsp;&nbsp;&nbsp;&nbsp; State Code: ${c(x||"")}</div>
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
          ${m}
        </tbody>
      </table>
    </div>

    <div class="table-subtotal-bar">
      <span>${c(B)}</span>
      <span class="num">${Math.round(L)} &nbsp;&nbsp; ${k.toFixed(2)}</span>
      <span></span>
      <span class="num">${K.toFixed(2)}</span>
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
            ${ft}
          </tbody>
        </table>

        <div class="words-upi-row">
          <div>
            <div style="font-weight:700;margin-bottom:8px;">
              Rupees: ${c(Ut(Y))}
            </div>
            <div style="font-weight:700;font-size:11px;">
              UPI ID: &nbsp;&nbsp; 9909923130@kotak
            </div>
          </div>
          <div class="upi-qr">
            <img id="np-upi-qr" src="${c(X)}" alt="UPI QR 9909923130@kotak" onerror="this.style.display='none'" />
          </div>
        </div>
      </div>

      <div class="bottom-right">
        <div class="totals-rows">
          <div class="tot-line"><span>SGST</span><span>${j.toFixed(2)}</span></div>
          <div class="tot-line"><span>CGST</span><span>${J.toFixed(2)}</span></div>
          <div class="tot-line"><span>Rounding Off</span><span>${Z.toFixed(2)}</span></div>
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
</html>`}function Qt(e){const r=jt(e),b=(e==null?void 0:e.invoiceNumber)||`DB-T-${Date.now().toString().slice(-4)}`,h=Array.isArray(e==null?void 0:e.items)?e.items:[],g=Number(e==null?void 0:e.taxableSubtotal)||h.reduce((l,d)=>l+(Number(d.lineSubtotal??d.itemTotal)||0),0),f=Number(e==null?void 0:e.totalGstAmount)||h.reduce((l,d)=>l+(Number(d.lineGst)||0),0),i=Number(e==null?void 0:e.grandTotal)>0?Number(e.grandTotal):g+f,F=`upi://pay?pa=9909923130@kotak&pn=NIYANSH%20PHARMA&am=${Math.round(i).toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Bill ${b}`)}`,x=window.open("","_blank");if(x)return x.document.open(),x.document.write(r),x.document.close(),mt(()=>import("./browser-BJzWpxwN.js").then(l=>l.b),[]).then(l=>(l.default||l).toDataURL(F,{width:180,margin:1})).then(l=>{try{const d=x.document.getElementById("np-upi-qr");d&&l&&(d.src=l)}catch{}}).catch(()=>{}),setTimeout(()=>{try{x.focus()}catch{}},300),!0;try{const l=new Blob([r],{type:"text/html;charset=utf-8"}),d=URL.createObjectURL(l),S=document.createElement("a");return S.href=d,S.target="_blank",S.rel="noopener noreferrer",document.body.appendChild(S),S.click(),document.body.removeChild(S),setTimeout(()=>URL.revokeObjectURL(d),6e4),!0}catch{return!1}}function Vt(e){if(!e)return!1;const r=new Date,b=r.toISOString().split("T")[0],h=e.createdAt?new Date(e.createdAt):r,g=At(Number.isNaN(h.getTime())?r:h),f=e.orderNumber||e.invoiceNumber||`DB-T-${Date.now().toString().slice(-4)}`,i=a=>`"${String(a??"").replace(/"/g,'""')}"`,R=['"NIYANSH PHARMA - GST TAX INVOICE"',`${i(`Bill #: ${f}`)},${i(`Date: ${g}`)},${i(`To: ${e.shopName||"Chemist Store"}`)},${i(`Ph: ${e.retailerMobile||"N/A"}`)},${i(`GSTIN: ${e.gstin||""}`)}`,'""'],F=["Sr.","HSN","Product","Pack","Mfg","Qty","FQ","MRP","Batch","Exp.","Rate","Disc","Taxable","GST%","Amount"],x=(e.items||[]).map((a,G)=>{const P=Number(a.boxes??a.quantity??a.totalUnits)||1,_=Number(a.bonusUnits??a.freeQty??a.fq)||0,V=Number(a.totalUnits)||P*(Number(a.unitsPerBox)||1),B=Number(a.unitPrice??a.rate??a.price)||0,D=Number(a.mrp)||0,H=Number(a.discount??a.disc)||0,X=a.gstRate!==void 0?Number(a.gstRate):a.salesGst!==void 0?Number(a.salesGst):5,c=Number(a.lineSubtotal??a.itemTotal)||Math.round(V*B*(1-H/100)*100)/100,L=String(a.company||a.manufacturer||a.mfg||"").trim().slice(0,8).toUpperCase(),k=a.packing||(a.unitsPerBox?`${a.unitsPerBox}U`:"");return[G+1,i(a.hsnCode||"30049099"),i(a.productName||a.name||""),i(k),i(L),P.toFixed(1),_.toFixed(1),D>0?D.toFixed(2):"-",i(a.batchNumber||a.batchNo||a.batch||""),i(a.expiryDate||a.exp||""),B.toFixed(2),H.toFixed(1),c.toFixed(2),X,c.toFixed(2)]}),l=Number(e.subTotal)||0,d=Number(e.gstAmount)||0,S=Math.round(Number(e.grandTotal)||l+d);x.push([]),x.push(['"SUMMARY"',i(`Bill #: ${f}`),i(e.shopName||"Chemist"),'""','""','""','""','""','""','""','""','""',i(`Taxable: ${l.toFixed(2)}`),i(`GST: ${d.toFixed(2)}`),i(`Grand Total: ${S.toFixed(2)}`)]);const z="\uFEFF"+[...R,F.join(","),...x.map(a=>Array.isArray(a)?a.join(","):"")].join(`
`),W=new Blob([z],{type:"text/csv;charset=utf-8;"}),C=URL.createObjectURL(W),I=document.createElement("a");return I.setAttribute("href",C),I.setAttribute("download",`Niyansh_Pharma_Invoice_${f}_${b}.csv`),document.body.appendChild(I),I.click(),document.body.removeChild(I),setTimeout(()=>URL.revokeObjectURL(C),1e4),!0}async function Yt(e){try{const r=await fetch(e);if(!r.ok)return null;const b=await r.blob();return await new Promise(h=>{const g=new FileReader;g.onloadend=()=>h(g.result),g.onerror=()=>h(null),g.readAsDataURL(b)})}catch{return null}}async function Xt(e={}){var It,Gt,Dt;const{invoiceNumber:r,invoiceDate:b,shopName:h="Retail Chemist Store",retailerMobile:g="N/A",address:f="",gstin:i="",drugLicense:R="",pan:F="",stateCode:x="",outstanding:l=null,billType:d="Credit",items:S=[],taxableSubtotal:z=0,totalGstAmount:W=0,grandTotal:C=0,paymentStatus:I="Pending"}=e,[{jsPDF:a},G,P]=await Promise.all([mt(()=>import("./jspdf.es.min-BK6FtK09.js").then(n=>n.j),__vite__mapDeps([0,1,2,3,4,5,6,7])),mt(()=>import("./jspdf.plugin.autotable-DYHf0IZ0.js"),[]),mt(()=>import("./browser-BJzWpxwN.js").then(n=>n.b),[])]),_=G.default||G,V=P.default||P,B=r||`DB-T-${Date.now().toString().slice(-4)}`,D=String(B).replace(/[^a-zA-Z0-9_-]/g,"_"),H=b?new Date(b):new Date,X=Number.isNaN(H.getTime())?new Date:H,c=At(X),L=zt(X),k=d||(String(I).toLowerCase().includes("paid")?"Paid":"Credit"),t=new a({orientation:"portrait",unit:"mm",format:"a4"}),s=8,E=t.internal.pageSize.getWidth(),m=E-s*2,K=typeof window<"u"&&((It=window.location)!=null&&It.origin)?window.location.origin:"",rt=K?`${K}/logo-header.png`:"/logo-header.png";let j=0,J=0,it=0,Y=0;const Z=new Map,ft=S.map((n,gt)=>{const wt=Number(n.boxes??n.quantity??n.totalUnits)||1,Mt=Number(n.bonusUnits??n.freeQty??n.fq)||0,Ct=Number(n.totalUnits)||wt*(Number(n.unitsPerBox)||1),Pt=Number(n.unitPrice??n.rate??n.price)||0,xt=Number(n.mrp)||0,Bt=Number(n.discount??n.disc)||0,Tt=n.gstRate!==void 0&&n.gstRate!==null&&n.gstRate!==""?Number(n.gstRate):n.salesGst!==void 0&&n.salesGst!==null&&n.salesGst!==""?Number(n.salesGst):5,at=Number(n.lineSubtotal??n.itemTotal)||Math.round(Ct*Pt*(1-Bt/100)*100)/100,kt=n.pricingMode==="mrp"&&xt>0,Ht=kt?Math.round(Ct*xt*100)/100:0,Ft=Number(n.lineGst)||(kt?Math.round((Ht-at)*100)/100:Math.round(at*Tt/100*100)/100);j+=wt,J+=Mt,it+=at,Y+=Ft;const $t=Number.isFinite(Tt)?Tt:5,yt=Z.get($t)||{taxable:0,sgst:0,cgst:0},Ot=Math.round(Ft/2*100)/100;Z.set($t,{taxable:yt.taxable+at,sgst:yt.sgst+Ot,cgst:yt.cgst+(Ft-Ot)});const Lt=String(n.company||n.manufacturer||n.mfg||"").trim().slice(0,7).toUpperCase(),Et=n.packing||(n.unitsPerBox?`${n.unitsPerBox}U`:"");return[String(gt+1),String(n.hsnCode||"30049099"),String(n.productName||n.name||""),String(Et),Lt,wt.toFixed(1),Mt.toFixed(1),xt>0?xt.toFixed(2):"-",String(n.batchNumber||n.batchNo||n.batch||""),String(n.expiryDate||n.exp||""),Pt.toFixed(2),Bt.toFixed(1),at.toFixed(2),String($t),at.toFixed(2)]}),tt=Number(z)>0?Number(z):Math.round(it*100)/100,et=Number(W)>0?Number(W):Math.round(Y*100)/100,lt=Math.round(et/2*100)/100,bt=Math.round((et-lt)*100)/100,dt=Number(C)>0?Number(C):tt+et,o=Math.round(dt),q=Math.round((o-dt)*100)/100,O=`upi://pay?pa=9909923130@kotak&pn=NIYANSH%20PHARMA&am=${o.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Bill ${B}`)}`,[ct,pt]=await Promise.all([Yt(rt),V.toDataURL(O,{width:160,margin:1}).catch(()=>null)]),u=s,$=30,N=73,y=46,A=m-N-y;t.setDrawColor(0),t.setLineWidth(.35),t.rect(s,u,m,$),t.line(s+N,u,s+N,u+$),t.line(s+N+y,u,s+N+y,u+$),t.setFont("times","bold"),t.setFontSize(9.5),t.text("NIYANSH PHARMA",s+2,u+4.2),t.setFont("times","normal"),t.setFontSize(7.2);const ut=t.splitTextToSize("BLOCK NO.52B, FIRST FLOOR,PANCHAYAT NAGAR-RAM PARK MAIN ROAD,UNI. ROAD , RAJKOT",N-4);t.text(ut,s+2,u+7.8);const Q=u+7.8+ut.length*3;t.setFont("times","bold"),t.text("Ph. : 9909923770, 9909923130",s+2,Q+.5),t.setFont("times","normal"),t.text("D.L.No.:20B, 264618, 21B, 264619",s+2,Q+3.8),t.text("GSTIN: 24BVXPP6108F2Z7",s+2,Q+7),t.text("PAN No.BVXPP6108F",s+2,Q+10.2),t.text("FSSAI NO.20726030000567",s+2,Q+13.4);const M=s+N;if(t.setFont("times","bold"),t.setFontSize(8.5),t.text("GST Tax Invoice",M+2,u+4.2),t.text(String(k),M+y-2,u+4.2,{align:"right"}),t.setFontSize(7.6),t.text(`Bill # ${B}`,M+2,u+8),t.text(c,M+y-2,u+8,{align:"right"}),ct)try{t.addImage(ct,"PNG",M+7,u+10.5,32,16)}catch{}const w=s+N+y;t.setFont("times","normal"),t.setFontSize(7.5),t.text("To,",w+2,u+4.2),t.setFont("times","bold"),t.text("Original / Duplicate",w+A-2,u+4.2,{align:"right"}),t.setFontSize(8.8);const nt=t.splitTextToSize(String(h).toUpperCase(),A-4);t.text(nt,w+2,u+8.2),t.setFont("times","normal"),t.setFontSize(7.2);let U=u+8.2+nt.length*3.4;if(f){const n=t.splitTextToSize(String(f),A-4);t.text(n.slice(0,2),w+2,U),U+=Math.min(2,n.length)*3.1}t.text(`Ph: ${g}   GSTIN: ${i||""}`,w+2,U+1.5),t.text(`D.L.NO: ${R||""}`,w+2,U+4.8),t.text(`PAN.. ${F||""}   State Code: ${x||""}`,w+2,U+8.1),_(t,{startY:u+$,margin:{left:s,right:s},tableWidth:m,head:[["Sr.","HSN","Product","Pack","Mfg","Qty","FQ","MRP","Batch","Exp.","Rate","Disc","Taxable","GST%","Amount"]],body:ft,theme:"grid",styles:{font:"times",fontSize:6.8,cellPadding:1.1,textColor:[0,0,0],lineColor:[0,0,0],lineWidth:.15,overflow:"linebreak"},headStyles:{fillColor:[255,255,255],textColor:[0,0,0],fontStyle:"bold",lineWidth:.25},columnStyles:{0:{halign:"right",cellWidth:6.5},1:{halign:"center",cellWidth:13},2:{halign:"left",cellWidth:37},3:{halign:"left",cellWidth:12},4:{halign:"left",cellWidth:10},5:{halign:"right",cellWidth:8.5},6:{halign:"right",cellWidth:7.5},7:{halign:"right",cellWidth:11.5},8:{halign:"left",cellWidth:15},9:{halign:"center",cellWidth:9.5},10:{halign:"right",cellWidth:11.5},11:{halign:"right",cellWidth:7.5},12:{halign:"right",cellWidth:14.5},13:{halign:"right",cellWidth:8},14:{halign:"right",cellWidth:22}}});let p=((Gt=t.lastAutoTable)==null?void 0:Gt.finalY)||u+$+20;p>230&&(t.addPage(),p=s);const ht=5.5;t.setDrawColor(0),t.setLineWidth(.3),t.rect(s,p,m,ht),t.setFont("times","normal"),t.setFontSize(7.5),t.text(L,s+2,p+3.8),t.text(`${Math.round(j)}   ${J.toFixed(2)}`,s+96,p+3.8,{align:"right"}),t.text(tt.toFixed(2),s+m-2,p+3.8,{align:"right"}),p+=ht;const v=122,St=m-v,Wt=Z.size>0?Array.from(Z.entries()).map(([n,gt])=>[gt.taxable.toFixed(2),String(n/2),String(n/2),gt.sgst.toFixed(2),gt.cgst.toFixed(2),"0.00","0.00"]):[[tt.toFixed(2),"2.5","2.5",lt.toFixed(2),bt.toFixed(2),"0.00","0.00"]];_(t,{startY:p,margin:{left:s,right:E-(s+v)},tableWidth:v,head:[["Taxable","SGST%","CGST%","SGST","CGST","IGST%","IGST"]],body:Wt,theme:"grid",styles:{font:"times",fontSize:7.2,cellPadding:1.2,halign:"right",textColor:[0,0,0],lineColor:[0,0,0],lineWidth:.2},headStyles:{fillColor:[226,232,240],textColor:[0,0,0],fontStyle:"bold"}});const vt=((Dt=t.lastAutoTable)==null?void 0:Dt.finalY)||p+12,ot=Math.max(36,vt-p+24);t.rect(s,p,m,ot),t.line(s+v,p,s+v,p+ot),t.setFont("times","bold"),t.setFontSize(7.5);const _t=t.splitTextToSize(`Rupees: ${Ut(o)}`,v-30);if(t.text(_t,s+2,vt+5),t.text("UPI ID:    9909923130@kotak",s+2,p+ot-4),pt)try{t.addImage(pt,"PNG",s+v-24,p+ot-23,21,21)}catch{}const st=s+v;t.setFont("times","normal"),t.setFontSize(8);let T=p+4.5;t.text("SGST",st+3,T),t.text(lt.toFixed(2),s+m-3,T,{align:"right"}),T+=4.5,t.text("CGST",st+3,T),t.text(bt.toFixed(2),s+m-3,T,{align:"right"}),T+=4.5,t.text("Rounding Off",st+3,T),t.text(q.toFixed(2),s+m-3,T,{align:"right"}),l!=null&&l!==""&&(T+=4.5,t.setFont("times","bold"),t.text("Outstanding:",st+3,T),t.text(Number(l).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2}),s+m-3,T,{align:"right"}));const Rt=9,Nt=p+ot-Rt;return t.setFillColor(226,232,240),t.rect(st,Nt,St,Rt,"FD"),t.setFont("times","bold"),t.setFontSize(10.5),t.text("Grand Total   Rs.",st+3,Nt+6),t.text(o.toFixed(2),s+m-3,Nt+6,{align:"right"}),p+=ot,t.setFont("times","bold"),t.setFontSize(7.5),t.text("KOTAK BANK   AC no.99099 23130   IFSC CODE : KKBK0002805",s+2,p+4.5),t.text("For, NIYANSH PHARMA",s+m-2,p+4.5,{align:"right"}),t.setFont("times","normal"),t.setFontSize(7.2),t.text("Subject to RAJKOT Jurisdiction",s+2,p+13.5),t.text("E & O.E.",s+52,p+13.5),t.text("18% Interest P.a. Will be Charges after due date",s+74,p+13.5),t.setFont("times","bold"),t.text("Page 1 of 1",s+144,p+13.5),t.text("Authorized Signatory",s+m-2,p+13.5,{align:"right"}),t.save(`Niyansh_Pharma_Invoice_${D}.pdf`),!0}export{Vt as a,Xt as d,Qt as o};
