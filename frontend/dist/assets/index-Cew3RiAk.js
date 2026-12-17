const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/About-AabyFTdN.js","assets/vendor-ui-CqPRAtMA.js","assets/vendor-core-DCastryc.js","assets/usePageSeo-hY1zyckI.js","assets/EnterpriseMotion-D6nf7Q0O.js","assets/vendor-charts-BLWEo8o8.js","assets/index-Cv7Rbbxj.js","assets/settingsCache-D2rWjmvE.js","assets/vendor-icons-H_YaFBCI.js","assets/vendor-data-GAlqT3CV.js","assets/Products-CaUitCKn.js","assets/ProductCard-B0U_P2mi.js","assets/WatermarkedImage-DsEtqipA.js","assets/pricing-D_-ivTg2.js","assets/SkeletonLoader-Gz5nAlbE.js","assets/OurProducts-CyxKr2y5.js","assets/ProductDetail-4BjZwIXa.js","assets/Contact-6btGy0UP.js","assets/Career-CuFTT19z.js","assets/Partner-BB7byuFm.js","assets/Supplier-DocBmHn1.js","assets/Manufacturing-B9ny31u_.js","assets/QuickOrder-ZXxQY1t_.js","assets/invoiceTemplate-BcxNXHz2.js","assets/useBodyScrollLock-CID44XP9.js","assets/whatsappTemplates-CWmm_lxv.js","assets/OutstandingLedger-Zb4pd3Y-.js","assets/PaymentGatewayModal-C4PmSeQA.js","assets/browser-BJzWpxwN.js","assets/i18nErrors-tqirfVXW.js","assets/paymentStatusBadge-BzLlFtBy.js","assets/RetailerDashboard-CHMP4CHu.js","assets/AnimatedOrderTracker-C1maqZXn.js","assets/Cart-BzEcRGzl.js","assets/cartPricing-CScTwIkg.js","assets/Checkout-G1gytz8A.js","assets/Checkout-CIGW-MKW.css","assets/OrderConfirmation-D0yc0cQU.js","assets/CompanyDirectory-DvYA3-nB.js","assets/CompanyDetail-BA2_j11z.js","assets/SecurityCheck-BjVlNJf7.js","assets/PrivacyPolicy-BNsq-0SX.js","assets/DeleteAccount-DF37BIM7.js","assets/Admin-B_G2Vsk5.js","assets/vendor-xlsx-CKN5doRT.js","assets/jspdf.es.min-CSa5SQSK.js","assets/jspdf.plugin.autotable-DYHf0IZ0.js"])))=>i.map(i=>d[i]);
var C=Object.defineProperty;var k=(t,n,e)=>n in t?C(t,n,{enumerable:!0,configurable:!0,writable:!0,value:e}):t[n]=e;var b=(t,n,e)=>k(t,typeof n!="symbol"?n+"":n,e);import{j as a,u as O,m as j}from"./vendor-ui-CqPRAtMA.js";import{b as N,r as m,R as x}from"./vendor-core-DCastryc.js";import{Q as B,c as M}from"./vendor-data-GAlqT3CV.js";import{A as V,R as U,H as z,P as H,M as q,a as W}from"./vendor-icons-H_YaFBCI.js";(function(){const n=document.createElement("link").relList;if(n&&n.supports&&n.supports("modulepreload"))return;for(const i of document.querySelectorAll('link[rel="modulepreload"]'))r(i);new MutationObserver(i=>{for(const o of i)if(o.type==="childList")for(const s of o.addedNodes)s.tagName==="LINK"&&s.rel==="modulepreload"&&r(s)}).observe(document,{childList:!0,subtree:!0});function e(i){const o={};return i.integrity&&(o.integrity=i.integrity),i.referrerPolicy&&(o.referrerPolicy=i.referrerPolicy),i.crossOrigin==="use-credentials"?o.credentials="include":i.crossOrigin==="anonymous"?o.credentials="omit":o.credentials="same-origin",o}function r(i){if(i.ep)return;i.ep=!0;const o=e(i);fetch(i.href,o)}})();var _={},E=N;_.createRoot=E.createRoot,_.hydrateRoot=E.hydrateRoot;const F="modulepreload",G=function(t){return"/"+t},v={},c=function(n,e,r){let i=Promise.resolve();if(e&&e.length>0){document.getElementsByTagName("link");const s=document.querySelector("meta[property=csp-nonce]"),u=(s==null?void 0:s.nonce)||(s==null?void 0:s.getAttribute("nonce"));i=Promise.allSettled(e.map(p=>{if(p=G(p),p in v)return;v[p]=!0;const l=p.endsWith(".css"),y=l?'[rel="stylesheet"]':"";if(document.querySelector(`link[href="${p}"]${y}`))return;const h=document.createElement("link");if(h.rel=l?"stylesheet":F,l||(h.as="script"),h.crossOrigin="",h.href=p,u&&h.setAttribute("nonce",u),document.head.appendChild(h),l)return new Promise((S,P)=>{h.addEventListener("load",S),h.addEventListener("error",()=>P(new Error(`Unable to preload CSS for ${p}`)))})}))}function o(s){const u=new Event("vite:preloadError",{cancelable:!0});if(u.payload=s,window.dispatchEvent(u),!u.defaultPrevented)throw s}return i.then(s=>{for(const u of s||[])u.status==="rejected"&&o(u.reason);return n().catch(o)})},le=new B({defaultOptions:{queries:{staleTime:60*1e3,gcTime:15*60*1e3,refetchOnWindowFocus:!1,retry:1}}});function D(t){var e;const n={};if(Array.isArray(t))for(const r of t){const i=(e=r==null?void 0:r.product)==null?void 0:e._id;i&&(n[i]=Math.max(0,Number(r.quantity)||0))}return n}function Y(){if(typeof window>"u")return{};try{if(!localStorage.getItem("niyansh_user"))return{};const n=localStorage.getItem("niyansh_enquiry_cart");return n?D(JSON.parse(n)):{}}catch{return{}}}const ue=M(t=>({qtyById:Y(),syncFromItems:n=>t({qtyById:D(n)}),clearMap:()=>t({qtyById:{}})})),$=m.createContext();function pe(){const t=m.useContext($);return t||{theme:"light",setTheme:()=>{},toggleTheme:()=>{},cycleTheme:()=>{},toggleBW:()=>{},isDark:!1,isBW:!1}}const I=m.createContext();function fe(){const t=m.useContext(I);if(!t)throw new Error("useLanguage must be used within a LanguageProvider");return t}const J=m.createContext();function me(){const t=m.useContext(J);if(!t)try{const n=localStorage.getItem("niyansh_user"),e=localStorage.getItem("niyansh_token"),r=n?JSON.parse(n):null;return{user:r,token:e||"",isLoggedIn:!!r,login:()=>{},logout:()=>{},isAuthOpen:!1,openAuth:()=>window.dispatchEvent(new CustomEvent("open-auth")),closeAuth:()=>window.dispatchEvent(new CustomEvent("close-auth"))}}catch{return{user:null,token:"",isLoggedIn:!1,login:()=>{},logout:()=>{},isAuthOpen:!1,openAuth:()=>window.dispatchEvent(new CustomEvent("open-auth")),closeAuth:()=>window.dispatchEvent(new CustomEvent("close-auth"))}}return t}const K=new Set;function T(){K.forEach(t=>{try{t()}catch{}})}typeof window<"u"&&!window.__npInstallHookAttached&&(window.__npInstallHookAttached=!0,window.addEventListener("beforeinstallprompt",t=>{t.preventDefault(),T()}),window.addEventListener("appinstalled",()=>{try{localStorage.setItem("niyansh_pwa_installed","true")}catch{}T()}));class Q extends x.Component{constructor(e){super(e);b(this,"handleReset",async()=>{if(this.setState({hasError:!1,error:null,errorInfo:null}),this.props.onReset)this.props.onReset();else{if(typeof window<"u"&&"caches"in window)try{const e=await caches.keys();await Promise.all(e.map(r=>caches.delete(r)))}catch{}window.location.reload()}});this.state={hasError:!1,error:null,errorInfo:null}}static getDerivedStateFromError(e){return{hasError:!0,error:e}}componentDidCatch(e,r){console.error("ErrorBoundary caught an error:",e,r),this.setState({errorInfo:r})}render(){const e=this.props.t||((r,i)=>i);return this.state.hasError?this.props.fallback?this.props.fallback:a.jsxs("div",{style:{padding:"40px 20px",maxWidth:"650px",margin:"40px auto",textAlign:"center",backgroundColor:"var(--bg-surface, #ffffff)",border:"1px solid var(--border-light, #e2e8f0)",borderRadius:"16px",boxShadow:"0 10px 25px -5px rgba(0, 0, 0, 0.08)"},children:[a.jsx("div",{style:{width:"64px",height:"64px",borderRadius:"50%",backgroundColor:"#fee2e2",color:"#dc2626",display:"flex",alignItems:"center",justifyContent:"center",margin:"0 auto 20px"},children:a.jsx(V,{size:32})}),a.jsx("h2",{style:{fontSize:"1.4rem",fontWeight:"800",color:"#1e293b",marginBottom:"8px"},children:this.props.title||e("errorBoundary.title","Something went wrong in this section")}),a.jsx("p",{style:{fontSize:"0.92rem",color:"#64748b",marginBottom:"24px",lineHeight:1.6},children:this.props.message||e("errorBoundary.message","An unexpected rendering issue occurred. Our system recorded this incident.")}),this.state.error&&a.jsx("pre",{style:{textAlign:"left",padding:"10px 12px",backgroundColor:"var(--bg-surface-alt, #f8fafc)",border:"1px solid var(--border-light, #cbd5e1)",borderRadius:"8px",fontSize:"0.75rem",color:"#dc2626",overflowX:"auto",marginBottom:"20px",whiteSpace:"pre-wrap",wordBreak:"break-word"},children:this.state.error.message||this.state.error.toString()}),a.jsxs("div",{style:{display:"flex",gap:"12px",justifyContent:"center",flexWrap:"wrap"},children:[a.jsxs("button",{onClick:this.handleReset,className:"btn btn-primary",style:{display:"inline-flex",alignItems:"center",gap:"8px",padding:"10px 20px",fontWeight:"700"},children:[a.jsx(U,{size:16}),a.jsx("span",{children:e("errorBoundary.reloadSection","Reload Section")})]}),a.jsxs("a",{href:"/",className:"btn btn-outline",style:{display:"inline-flex",alignItems:"center",gap:"8px",padding:"10px 20px",fontWeight:"700",textDecoration:"none"},children:[a.jsx(z,{size:16}),a.jsx("span",{children:e("errorBoundary.returnHome","Return Home")})]})]})]}):this.props.children}}function he(t){const n=m.useContext(I);return a.jsx(Q,{...t,t:n==null?void 0:n.t})}const X="niyansh_live_sync_channel",L="niyansh_live_sync_event",ge={PRODUCT_DELETED:"PRODUCT_DELETED",PRODUCT_UPDATED:"PRODUCT_UPDATED",PRODUCT_CREATED:"PRODUCT_CREATED",PRODUCT_BULK_IMPORTED:"PRODUCT_BULK_IMPORTED",COMPANY_MUTATED:"COMPANY_MUTATED",SCHEME_MUTATED:"SCHEME_MUTATED",LEDGER_MUTATED:"LEDGER_MUTATED",ORDER_MUTATED:"ORDER_MUTATED",SETTINGS_UPDATED:"SETTINGS_UPDATED"};let g=null;if(typeof window<"u"&&"BroadcastChannel"in window)try{g=new BroadcastChannel(X)}catch(t){console.warn("BroadcastChannel initialization error:",t)}function we(t,n={}){const e={type:t,payload:n,timestamp:Date.now()};if(g)try{g.postMessage(e)}catch(r){console.warn("BroadcastChannel postMessage error:",r)}if(typeof window<"u"&&window.localStorage)try{window.localStorage.setItem(L,JSON.stringify(e))}catch{}if(typeof window<"u")try{window.dispatchEvent(new CustomEvent("niyansh_live_event",{detail:e}))}catch{}}function Z(t,n={}){if(typeof window>"u")return()=>{};const{enableFocusRevalidate:e=!0,minFocusIntervalMs:r=2500}=n;let i=Date.now();const o=l=>{l.data&&typeof t=="function"&&t(l.data)},s=l=>{if(l.key===L&&l.newValue)try{const y=JSON.parse(l.newValue);y&&typeof t=="function"&&t(y)}catch{}},u=l=>{l.detail&&typeof t=="function"&&t(l.detail)},p=()=>{if(!e)return;const l=Date.now();l-i>r&&(i=l,typeof t=="function"&&t({type:"TAB_FOCUSED_REVALIDATE",timestamp:l}))};return g&&g.addEventListener("message",o),window.addEventListener("storage",s),window.addEventListener("niyansh_live_event",u),e&&(window.addEventListener("focus",p),document.addEventListener("visibilitychange",()=>{document.visibilityState==="visible"&&p()})),()=>{g&&g.removeEventListener("message",o),window.removeEventListener("storage",s),window.removeEventListener("niyansh_live_event",u),e&&(window.removeEventListener("focus",p),document.removeEventListener("visibilitychange",p))}}function ye(t,n=[],e={}){const r=m.useRef(t);m.useEffect(()=>{r.current=t},[t]),m.useEffect(()=>{const i=Z(o=>{r.current&&r.current(o)},e);return()=>{i()}},n)}function ee(){const t=O();return a.jsxs("div",{className:"np-m-page",children:[a.jsx("style",{children:`
        .np-m-page {
          min-height: 100vh;
          min-height: 100dvh;
          width: 100%;
          box-sizing: border-box;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: clamp(20px, 4vw, 40px) clamp(16px, 4vw, 24px);
          background:
            radial-gradient(680px circle at 50% 0%, rgba(12, 61, 108, 0.06), transparent 70%),
            #f8fafc;
          font-family: 'Plus Jakarta Sans', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
          color: #0f172a;
        }
        .np-m-card {
          width: 100%;
          max-width: 500px;
          box-sizing: border-box;
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 20px;
          padding: clamp(28px, 5vw, 44px) clamp(20px, 5vw, 40px);
          text-align: center;
          box-shadow: 0 18px 50px -18px rgba(15, 23, 42, 0.12);
        }
        .np-m-logo {
          display: block;
          height: clamp(54px, 10vw, 72px);
          width: auto;
          max-width: 210px;
          margin: 0 auto 20px;
          object-fit: contain;
        }
        .np-m-pill {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 5px 12px;
          border-radius: 999px;
          background: #f0fdfa;
          border: 1px solid #ccfbf1;
          color: #0f766e;
          font-size: 0.74rem;
          font-weight: 700;
          letter-spacing: 0.04em;
          text-transform: uppercase;
          margin-bottom: 18px;
        }
        .np-m-dot {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: #14b8a6;
          animation: npDotPulse 1.8s ease-in-out infinite;
        }
        @keyframes npDotPulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.45; transform: scale(0.8); }
        }
        .np-m-title {
          margin: 0 0 10px;
          font-size: clamp(1.45rem, 4.2vw, 1.85rem);
          font-weight: 800;
          letter-spacing: -0.025em;
          color: #0c3d6c;
          line-height: 1.2;
        }
        .np-m-desc {
          margin: 0 auto 24px;
          max-width: 400px;
          font-size: clamp(0.88rem, 2.4vw, 0.96rem);
          line-height: 1.6;
          color: #64748b;
        }
        .np-m-track {
          width: 100%;
          max-width: 260px;
          height: 3px;
          margin: 0 auto 28px;
          background: #e2e8f0;
          border-radius: 999px;
          overflow: hidden;
        }
        .np-m-bar {
          width: 40%;
          height: 100%;
          border-radius: 999px;
          background: linear-gradient(90deg, #0c3d6c, #14b8a6);
          animation: npBarSlide 1.7s ease-in-out infinite;
        }
        @keyframes npBarSlide {
          0% { transform: translateX(-120%); }
          100% { transform: translateX(280%); }
        }
        .np-m-actions {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 10px;
          margin-bottom: 16px;
        }
        .np-m-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          padding: 12px 14px;
          border-radius: 10px;
          font-size: 0.86rem;
          font-weight: 700;
          text-decoration: none;
          box-sizing: border-box;
          width: 100%;
          transition: transform 0.15s ease, opacity 0.15s ease;
        }
        .np-m-btn:active {
          transform: scale(0.98);
        }
        .np-m-btn-primary {
          background: #0c3d6c;
          color: #ffffff;
        }
        .np-m-btn-primary:hover {
          opacity: 0.94;
        }
        .np-m-btn-wa {
          background: #f0fdf4;
          color: #15803d;
          border: 1px solid #bbf7d0;
        }
        .np-m-btn-wa:hover {
          background: #dcfce7;
        }
        .np-m-mail {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          font-size: 0.82rem;
          color: #64748b;
          text-decoration: none;
          font-weight: 600;
        }
        .np-m-mail:hover {
          color: #0c3d6c;
        }
        .np-m-footer {
          margin-top: 20px;
          font-size: 0.76rem;
          color: #94a3b8;
          font-weight: 500;
          text-align: center;
        }
        @media (max-width: 480px) {
          .np-m-actions {
            grid-template-columns: 1fr;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .np-m-dot,
          .np-m-bar {
            animation: none !important;
          }
        }
      `}),a.jsxs(j.main,{className:"np-m-card",initial:t?{opacity:1}:{opacity:0,y:14},animate:{opacity:1,y:0},transition:{duration:.45,ease:[.22,1,.36,1]},role:"main","aria-label":"Niyansh Pharma Scheduled Maintenance",children:[a.jsx("img",{src:"/niyansh.gif",alt:"Niyansh Pharma",className:"np-m-logo",onError:n=>{n.currentTarget.dataset.fallbackTried?n.currentTarget.style.display="none":(n.currentTarget.dataset.fallbackTried="1",n.currentTarget.src="/logo-header.png")}}),a.jsxs("div",{className:"np-m-pill",children:[a.jsx("span",{className:"np-m-dot"}),"Scheduled Maintenance"]}),a.jsx("h1",{className:"np-m-title",children:"We’re upgrading our portal"}),a.jsx("p",{className:"np-m-desc",children:"Niyansh Pharma is temporarily offline for scheduled system upgrades. We’ll be back shortly."}),a.jsx("div",{className:"np-m-track","aria-hidden":"true",children:a.jsx("div",{className:"np-m-bar"})}),a.jsxs("div",{className:"np-m-actions",children:[a.jsxs("a",{href:"tel:+919909923130",className:"np-m-btn np-m-btn-primary",children:[a.jsx(H,{size:15}),a.jsx("span",{children:"+91 99099 23130"})]}),a.jsxs("a",{href:"https://wa.me/919909923130",target:"_blank",rel:"noopener noreferrer",className:"np-m-btn np-m-btn-wa",children:[a.jsx(q,{size:15}),a.jsx("span",{children:"WhatsApp Support"})]})]}),a.jsxs("a",{href:"mailto:info@niyanshpharma.com",className:"np-m-mail",children:[a.jsx(W,{size:13}),a.jsx("span",{children:"info@niyanshpharma.com"})]})]}),a.jsx("footer",{className:"np-m-footer",children:"Niyansh Pharma • Rajkot, Gujarat © 2026"})]})}function d(t){return x.lazy(async()=>{try{return await t()}catch(n){const e=String((n==null?void 0:n.message)||n||"");if((e.includes("dynamically imported module")||e.includes("Importing a module script failed")||e.includes("ChunkLoadError")||e.includes("Failed to fetch"))&&typeof window<"u"){const i=Number(sessionStorage.getItem("np_chunk_reload_at")||0);if(Date.now()-i>15e3){if(sessionStorage.setItem("np_chunk_reload_at",String(Date.now())),"caches"in window)try{const o=await caches.keys();await Promise.all(o.map(s=>caches.delete(s)))}catch{}return window.location.reload(),new Promise(()=>{})}}throw n}})}d(()=>c(()=>import("./About-AabyFTdN.js"),__vite__mapDeps([0,1,2,3,4,5,6,7,8,9])));d(()=>c(()=>import("./Products-CaUitCKn.js"),__vite__mapDeps([10,1,2,11,12,13,8,14,4,5,6,3,9])));d(()=>c(()=>import("./OurProducts-CyxKr2y5.js"),__vite__mapDeps([15,1,2,11,12,13,8,14,4,5,6,3,9])));d(()=>c(()=>import("./ProductDetail-4BjZwIXa.js"),__vite__mapDeps([16,1,2,11,12,13,8,14,4,5,6,3,9])));d(()=>c(()=>import("./Contact-6btGy0UP.js"),__vite__mapDeps([17,1,2,4,5,6,3,8,9])));d(()=>c(()=>import("./Career-CuFTT19z.js"),__vite__mapDeps([18,1,2,4,5,6,3,8,9])));d(()=>c(()=>import("./Partner-BB7byuFm.js"),__vite__mapDeps([19,1,2,4,5,6,3,8,9])));d(()=>c(()=>import("./Supplier-DocBmHn1.js"),__vite__mapDeps([20,1,2,4,5,6,3,8,9])));d(()=>c(()=>import("./Manufacturing-B9ny31u_.js"),__vite__mapDeps([21,1,2,4,5,6,3,8,9])));d(()=>c(()=>import("./QuickOrder-ZXxQY1t_.js"),__vite__mapDeps([22,1,2,14,3,23,24,13,25,8,9])));d(()=>c(()=>import("./OutstandingLedger-Zb4pd3Y-.js"),__vite__mapDeps([26,1,2,14,3,24,27,28,29,8,30,9])));d(()=>c(()=>import("./RetailerDashboard-CHMP4CHu.js"),__vite__mapDeps([31,1,2,13,27,28,29,24,8,30,14,25,5,32,6,23,3,9])));d(()=>c(()=>import("./Cart-BzEcRGzl.js"),__vite__mapDeps([33,1,2,12,23,13,34,25,8,9])));d(()=>c(()=>import("./Checkout-G1gytz8A.js"),__vite__mapDeps([35,1,2,27,28,29,24,8,12,34,13,25,9,36])));d(()=>c(()=>import("./OrderConfirmation-D0yc0cQU.js"),__vite__mapDeps([37,1,2,23,32,6,25,24,8,14,9])));d(()=>c(()=>import("./CompanyDirectory-DvYA3-nB.js"),__vite__mapDeps([38,1,2,14,4,5,6,3,8,9])));d(()=>c(()=>import("./CompanyDetail-BA2_j11z.js"),__vite__mapDeps([39,1,2,14,12,11,13,8,4,5,6,3,9])));d(()=>c(()=>import("./SecurityCheck-BjVlNJf7.js"),__vite__mapDeps([40,1,2,8,3])));d(()=>c(()=>import("./PrivacyPolicy-BNsq-0SX.js"),__vite__mapDeps([41,1,2,8])));d(()=>c(()=>import("./DeleteAccount-DF37BIM7.js"),__vite__mapDeps([42,1,2,8,9])));d(()=>c(()=>import("./Admin-B_G2Vsk5.js"),__vite__mapDeps([43,1,2,44,45,46,29,3,14,24,8,7,30,32,6,25,23,12,9])));function te(){return a.jsx(ee,{})}let A=0;const ne=45;let f=null;function re(t=70,n=8,e=.035){try{if(typeof window>"u"||typeof navigator<"u"&&navigator.userActivation&&!navigator.userActivation.hasBeenActive)return;const r=window.AudioContext||window.webkitAudioContext;if(!r||(f||(f=new r),f.state==="suspended"&&f.resume().catch(()=>{}),f.state!=="running"))return;const i=f.createOscillator(),o=f.createGain();i.type="sine",i.frequency.setValueAtTime(t,f.currentTime),o.gain.setValueAtTime(e,f.currentTime),o.gain.exponentialRampToValueAtTime(1e-4,f.currentTime+n/1e3),i.connect(o),o.connect(f.destination),i.start(),i.stop(f.currentTime+n/1e3)}catch{}}function w(t="light"){var o;if(typeof window>"u"||typeof navigator<"u"&&navigator.userActivation&&!navigator.userActivation.hasBeenActive)return;const n=Date.now();if(n-A<ne)return;A=n;let e=[12],r=80;switch(t){case"selection":e=[8],r=95;break;case"light":e=[12],r=85;break;case"medium":e=[22],r=70;break;case"heavy":e=[35],r=60;break;case"success":e=[14,40,20],r=110;break;case"warning":e=[25,45,25],r=65;break;case"error":e=[35,50,35,50,40],r=50;break;default:e=[12]}let i=!1;if("navigator"in window&&typeof((o=window.navigator)==null?void 0:o.vibrate)=="function")try{i=window.navigator.vibrate(e)}catch{i=!1}i||re(r,Array.isArray(e)?e[0]:e,.03)}function ie(){if(typeof window>"u"||window.__NIYANSH_HAPTIC_ENGINE_INITIALIZED__)return;window.__NIYANSH_HAPTIC_ENGINE_INITIALIZED__=!0,window.triggerHaptic=w;const t=["button","a[href]",'input[type="checkbox"]','input[type="radio"]','input[type="button"]','input[type="submit"]',"select",'[role="button"]','[role="tab"]','[role="link"]',"summary",".btn",".admin-tab-chip",".admin-b2b-kpi-chip",".admin-b2b-btn",".brand-pill-card",".pharma-step-card",".product-card",".clickable",".mobile-bottom-nav a",".mobile-bottom-nav button","[data-haptic]"].join(","),n=e=>{var u;if(!e.isTrusted||e.isPrimary===!1||e.button!==void 0&&e.button!==0)return;const r=e.target;if(!r||!(r instanceof Element)||r.matches('input[type="text"], input[type="email"], input[type="password"], input[type="search"], input[type="number"], textarea')&&!r.hasAttribute("data-haptic"))return;const o=r.closest(t);if(!o)return;const s=o.getAttribute("data-haptic");if(s){w(s);return}o.classList.contains("btn-primary")||o.classList.contains("admin-b2b-btn-primary")?w("medium"):o.matches('input[type="checkbox"], input[type="radio"], [role="tab"], .admin-tab-chip')?w("selection"):o.classList.contains("btn-danger")||(u=o.getAttribute("title"))!=null&&u.toLowerCase().includes("delete")?w("heavy"):w("light")};window.addEventListener("pointerdown",n,{passive:!0,capture:!0})}ie();const R="".replace(/\/+$/,"");if(R){const t=window.fetch.bind(window);window.fetch=(...n)=>{const[e,r]=n,i=typeof window<"u"&&(window.location.hostname==="localhost"||window.location.hostname==="127.0.0.1");let o=null;if(typeof e=="string"&&e.startsWith("/api")&&!e.includes(".php")?o=e:typeof Request<"u"&&e instanceof Request&&typeof window<"u"&&e.url.startsWith(window.location.origin+"/api")&&!e.url.includes(".php")&&(o=e.url.replace(window.location.origin,"")),i||!o)return t(e,r);const s=`${R}${o}`;return typeof Request<"u"&&e instanceof Request?t(new Request(s,e)):t(s,r)}}_.createRoot(document.getElementById("root")).render(a.jsx(x.StrictMode,{children:a.jsx(te,{})}));if(typeof window<"u"&&"serviceWorker"in navigator){let t=!1;navigator.serviceWorker.addEventListener("controllerchange",()=>{if(!t){t=!0;try{const n=Number(sessionStorage.getItem("np_sw_reload_at")||0);if(Date.now()-n<1e4)return;sessionStorage.setItem("np_sw_reload_at",String(Date.now()))}catch{}window.location.reload()}}),window.addEventListener("load",()=>{navigator.serviceWorker.register("/sw.js",{updateViaCache:"none"}).then(n=>{n.update().catch(()=>{}),document.addEventListener("visibilitychange",()=>{document.visibilityState==="visible"&&n.update().catch(()=>{})})}).catch(()=>{})})}export{he as E,ge as S,c as _,ye as a,me as b,pe as c,ue as d,we as e,le as q,fe as u};
