const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/About-CAyBRtsu.js","assets/vendor-ui-CqPRAtMA.js","assets/vendor-core-DCastryc.js","assets/usePageSeo-hY1zyckI.js","assets/EnterpriseMotion-D6nf7Q0O.js","assets/vendor-charts-BLWEo8o8.js","assets/index-Cv7Rbbxj.js","assets/settingsCache-D2rWjmvE.js","assets/vendor-icons-Mj7jtX_C.js","assets/vendor-data-GAlqT3CV.js","assets/Products-DmoOwDYK.js","assets/ProductCard-DjD3edGM.js","assets/WatermarkedImage-DsEtqipA.js","assets/pricing-D_-ivTg2.js","assets/SkeletonLoader-Gz5nAlbE.js","assets/OurProducts-BtHYOMOh.js","assets/ProductDetail-Dxg0PCCm.js","assets/Contact-Dukbr_UN.js","assets/Career-CvaPok1A.js","assets/Partner-BaAAHhKh.js","assets/Supplier-C_fnCdwo.js","assets/Manufacturing-BgoNBDl-.js","assets/QuickOrder-C1oeC1uh.js","assets/invoiceTemplate-CkPFn28r.js","assets/useBodyScrollLock-CID44XP9.js","assets/whatsappTemplates-CWmm_lxv.js","assets/OutstandingLedger-CSWdsd8q.js","assets/PaymentGatewayModal-D0bAuDLQ.js","assets/browser-BJzWpxwN.js","assets/i18nErrors-tqirfVXW.js","assets/paymentStatusBadge-BzLlFtBy.js","assets/RetailerDashboard-C7RNpzpk.js","assets/AnimatedOrderTracker-BTjd4GuM.js","assets/Cart-BRZSMQRr.js","assets/cartPricing-CScTwIkg.js","assets/Checkout-BEm2SZrr.js","assets/Checkout-CIGW-MKW.css","assets/OrderConfirmation-r7TCV6lJ.js","assets/CompanyDirectory-Byo5ICYf.js","assets/CompanyDetail-DRmgdHqt.js","assets/SecurityCheck-CLZInFD1.js","assets/PrivacyPolicy-nRiyXYVf.js","assets/DeleteAccount-hBefsLRO.js","assets/Admin-CW4qvdiC.js","assets/vendor-xlsx-CKN5doRT.js","assets/jspdf.es.min-_Y8xvMWo.js","assets/jspdf.plugin.autotable-DYHf0IZ0.js"])))=>i.map(i=>d[i]);
var C=Object.defineProperty;var O=(t,n,e)=>n in t?C(t,n,{enumerable:!0,configurable:!0,writable:!0,value:e}):t[n]=e;var _=(t,n,e)=>O(t,typeof n!="symbol"?n+"":n,e);import{j as r,u as N,m as v}from"./vendor-ui-CqPRAtMA.js";import{b as B,r as m,R as y}from"./vendor-core-DCastryc.js";import{Q as U,c as V}from"./vendor-data-GAlqT3CV.js";import{A as M,R as I,H as z,P as H,S as W,a as q,M as F,b as G,c as Y}from"./vendor-icons-Mj7jtX_C.js";(function(){const n=document.createElement("link").relList;if(n&&n.supports&&n.supports("modulepreload"))return;for(const a of document.querySelectorAll('link[rel="modulepreload"]'))i(a);new MutationObserver(a=>{for(const o of a)if(o.type==="childList")for(const s of o.addedNodes)s.tagName==="LINK"&&s.rel==="modulepreload"&&i(s)}).observe(document,{childList:!0,subtree:!0});function e(a){const o={};return a.integrity&&(o.integrity=a.integrity),a.referrerPolicy&&(o.referrerPolicy=a.referrerPolicy),a.crossOrigin==="use-credentials"?o.credentials="include":a.crossOrigin==="anonymous"?o.credentials="omit":o.credentials="same-origin",o}function i(a){if(a.ep)return;a.ep=!0;const o=e(a);fetch(a.href,o)}})();var w={},E=B;w.createRoot=E.createRoot,w.hydrateRoot=E.hydrateRoot;const $="modulepreload",J=function(t){return"/"+t},T={},c=function(n,e,i){let a=Promise.resolve();if(e&&e.length>0){document.getElementsByTagName("link");const s=document.querySelector("meta[property=csp-nonce]"),p=(s==null?void 0:s.nonce)||(s==null?void 0:s.getAttribute("nonce"));a=Promise.allSettled(e.map(u=>{if(u=J(u),u in T)return;T[u]=!0;const d=u.endsWith(".css"),b=d?'[rel="stylesheet"]':"";if(document.querySelector(`link[href="${u}"]${b}`))return;const g=document.createElement("link");if(g.rel=d?"stylesheet":$,d||(g.as="script"),g.crossOrigin="",g.href=u,p&&g.setAttribute("nonce",p),document.head.appendChild(g),d)return new Promise((L,j)=>{g.addEventListener("load",L),g.addEventListener("error",()=>j(new Error(`Unable to preload CSS for ${u}`)))})}))}function o(s){const p=new Event("vite:preloadError",{cancelable:!0});if(p.payload=s,window.dispatchEvent(p),!p.defaultPrevented)throw s}return a.then(s=>{for(const p of s||[])p.status==="rejected"&&o(p.reason);return n().catch(o)})},me=new U({defaultOptions:{queries:{staleTime:60*1e3,gcTime:15*60*1e3,refetchOnWindowFocus:!1,retry:1}}});function D(t){var e;const n={};if(Array.isArray(t))for(const i of t){const a=(e=i==null?void 0:i.product)==null?void 0:e._id;a&&(n[a]=Math.max(0,Number(i.quantity)||0))}return n}function K(){if(typeof window>"u")return{};try{if(!localStorage.getItem("niyansh_user"))return{};const n=localStorage.getItem("niyansh_enquiry_cart");return n?D(JSON.parse(n)):{}}catch{return{}}}const ge=V(t=>({qtyById:K(),syncFromItems:n=>t({qtyById:D(n)}),clearMap:()=>t({qtyById:{}})})),Q=m.createContext();function he(){const t=m.useContext(Q);return t||{theme:"light",setTheme:()=>{},toggleTheme:()=>{},cycleTheme:()=>{},toggleBW:()=>{},isDark:!1,isBW:!1}}const S=m.createContext();function xe(){const t=m.useContext(S);if(!t)throw new Error("useLanguage must be used within a LanguageProvider");return t}const X=m.createContext();function be(){const t=m.useContext(X);if(!t)try{const n=localStorage.getItem("niyansh_user"),e=localStorage.getItem("niyansh_token"),i=n?JSON.parse(n):null;return{user:i,token:e||"",isLoggedIn:!!i,login:()=>{},logout:()=>{},isAuthOpen:!1,openAuth:()=>window.dispatchEvent(new CustomEvent("open-auth")),closeAuth:()=>window.dispatchEvent(new CustomEvent("close-auth"))}}catch{return{user:null,token:"",isLoggedIn:!1,login:()=>{},logout:()=>{},isAuthOpen:!1,openAuth:()=>window.dispatchEvent(new CustomEvent("open-auth")),closeAuth:()=>window.dispatchEvent(new CustomEvent("close-auth"))}}return t}const Z=new Set;function A(){Z.forEach(t=>{try{t()}catch{}})}typeof window<"u"&&!window.__npInstallHookAttached&&(window.__npInstallHookAttached=!0,window.addEventListener("beforeinstallprompt",t=>{t.preventDefault(),A()}),window.addEventListener("appinstalled",()=>{try{localStorage.setItem("niyansh_pwa_installed","true")}catch{}A()}));class ee extends y.Component{constructor(e){super(e);_(this,"handleReset",async()=>{if(this.setState({hasError:!1,error:null,errorInfo:null}),this.props.onReset)this.props.onReset();else{if(typeof window<"u"&&"caches"in window)try{const e=await caches.keys();await Promise.all(e.map(i=>caches.delete(i)))}catch{}window.location.reload()}});this.state={hasError:!1,error:null,errorInfo:null}}static getDerivedStateFromError(e){return{hasError:!0,error:e}}componentDidCatch(e,i){console.error("ErrorBoundary caught an error:",e,i),this.setState({errorInfo:i})}render(){const e=this.props.t||((i,a)=>a);return this.state.hasError?this.props.fallback?this.props.fallback:r.jsxs("div",{style:{padding:"40px 20px",maxWidth:"650px",margin:"40px auto",textAlign:"center",backgroundColor:"var(--bg-surface, #ffffff)",border:"1px solid var(--border-light, #e2e8f0)",borderRadius:"16px",boxShadow:"0 10px 25px -5px rgba(0, 0, 0, 0.08)"},children:[r.jsx("div",{style:{width:"64px",height:"64px",borderRadius:"50%",backgroundColor:"#fee2e2",color:"#dc2626",display:"flex",alignItems:"center",justifyContent:"center",margin:"0 auto 20px"},children:r.jsx(M,{size:32})}),r.jsx("h2",{style:{fontSize:"1.4rem",fontWeight:"800",color:"#1e293b",marginBottom:"8px"},children:this.props.title||e("errorBoundary.title","Something went wrong in this section")}),r.jsx("p",{style:{fontSize:"0.92rem",color:"#64748b",marginBottom:"24px",lineHeight:1.6},children:this.props.message||e("errorBoundary.message","An unexpected rendering issue occurred. Our system recorded this incident.")}),this.state.error&&r.jsx("pre",{style:{textAlign:"left",padding:"10px 12px",backgroundColor:"var(--bg-surface-alt, #f8fafc)",border:"1px solid var(--border-light, #cbd5e1)",borderRadius:"8px",fontSize:"0.75rem",color:"#dc2626",overflowX:"auto",marginBottom:"20px",whiteSpace:"pre-wrap",wordBreak:"break-word"},children:this.state.error.message||this.state.error.toString()}),r.jsxs("div",{style:{display:"flex",gap:"12px",justifyContent:"center",flexWrap:"wrap"},children:[r.jsxs("button",{onClick:this.handleReset,className:"btn btn-primary",style:{display:"inline-flex",alignItems:"center",gap:"8px",padding:"10px 20px",fontWeight:"700"},children:[r.jsx(I,{size:16}),r.jsx("span",{children:e("errorBoundary.reloadSection","Reload Section")})]}),r.jsxs("a",{href:"/",className:"btn btn-outline",style:{display:"inline-flex",alignItems:"center",gap:"8px",padding:"10px 20px",fontWeight:"700",textDecoration:"none"},children:[r.jsx(z,{size:16}),r.jsx("span",{children:e("errorBoundary.returnHome","Return Home")})]})]})]}):this.props.children}}function we(t){const n=m.useContext(S);return r.jsx(ee,{...t,t:n==null?void 0:n.t})}const te="niyansh_live_sync_channel",P="niyansh_live_sync_event",ye={PRODUCT_DELETED:"PRODUCT_DELETED",PRODUCT_UPDATED:"PRODUCT_UPDATED",PRODUCT_CREATED:"PRODUCT_CREATED",PRODUCT_BULK_IMPORTED:"PRODUCT_BULK_IMPORTED",COMPANY_MUTATED:"COMPANY_MUTATED",SCHEME_MUTATED:"SCHEME_MUTATED",LEDGER_MUTATED:"LEDGER_MUTATED",ORDER_MUTATED:"ORDER_MUTATED",SETTINGS_UPDATED:"SETTINGS_UPDATED"};let h=null;if(typeof window<"u"&&"BroadcastChannel"in window)try{h=new BroadcastChannel(te)}catch(t){console.warn("BroadcastChannel initialization error:",t)}function _e(t,n={}){const e={type:t,payload:n,timestamp:Date.now()};if(h)try{h.postMessage(e)}catch(i){console.warn("BroadcastChannel postMessage error:",i)}if(typeof window<"u"&&window.localStorage)try{window.localStorage.setItem(P,JSON.stringify(e))}catch{}if(typeof window<"u")try{window.dispatchEvent(new CustomEvent("niyansh_live_event",{detail:e}))}catch{}}function ne(t,n={}){if(typeof window>"u")return()=>{};const{enableFocusRevalidate:e=!0,minFocusIntervalMs:i=2500}=n;let a=Date.now();const o=d=>{d.data&&typeof t=="function"&&t(d.data)},s=d=>{if(d.key===P&&d.newValue)try{const b=JSON.parse(d.newValue);b&&typeof t=="function"&&t(b)}catch{}},p=d=>{d.detail&&typeof t=="function"&&t(d.detail)},u=()=>{if(!e)return;const d=Date.now();d-a>i&&(a=d,typeof t=="function"&&t({type:"TAB_FOCUSED_REVALIDATE",timestamp:d}))};return h&&h.addEventListener("message",o),window.addEventListener("storage",s),window.addEventListener("niyansh_live_event",p),e&&(window.addEventListener("focus",u),document.addEventListener("visibilitychange",()=>{document.visibilityState==="visible"&&u()})),()=>{h&&h.removeEventListener("message",o),window.removeEventListener("storage",s),window.removeEventListener("niyansh_live_event",p),e&&(window.removeEventListener("focus",u),document.removeEventListener("visibilitychange",u))}}function ve(t,n=[],e={}){const i=m.useRef(t);m.useEffect(()=>{i.current=t},[t]),m.useEffect(()=>{const a=ne(o=>{i.current&&i.current(o)},e);return()=>{a()}},n)}const re=[{icon:I,label:"Prompt ERP & Stock Sync",state:"Upgrading"},{icon:H,label:"B2B Ordering & GST Billing",state:"Optimizing"},{icon:W,label:"Chemist Portal Security",state:"Verifying"}];function ie(){const t=N(),n={hidden:t?{opacity:1}:{opacity:0,y:20,scale:.985},visible:{opacity:1,y:0,scale:1,transition:{duration:.5,ease:[.22,1,.36,1]}}};return r.jsxs("div",{className:"np-maint-root",children:[r.jsx("style",{children:`
        .np-maint-root {
          position: relative;
          min-height: 100vh;
          min-height: 100dvh;
          width: 100%;
          box-sizing: border-box;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: clamp(14px, 3vw, 32px);
          overflow-x: hidden;
          background: radial-gradient(circle at 15% 15%, rgba(14, 165, 233, 0.18) 0%, transparent 45%),
                      radial-gradient(circle at 85% 85%, rgba(20, 184, 166, 0.18) 0%, transparent 48%),
                      linear-gradient(145deg, #041224 0%, #071e38 48%, #0a3358 100%);
          font-family: 'Plus Jakarta Sans', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
          color: #f8fafc;
        }
        .np-maint-grid {
          position: absolute;
          inset: 0;
          pointer-events: none;
          background-image:
            linear-gradient(to right, rgba(148, 163, 184, 0.06) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(148, 163, 184, 0.06) 1px, transparent 1px);
          background-size: 44px 44px;
          mask-image: radial-gradient(circle at center, rgba(0, 0, 0, 0.85) 35%, transparent 85%);
          -webkit-mask-image: radial-gradient(circle at center, rgba(0, 0, 0, 0.85) 35%, transparent 85%);
        }
        .np-maint-card {
          position: relative;
          z-index: 1;
          width: 100%;
          max-width: 660px;
          box-sizing: border-box;
          background: rgba(255, 255, 255, 0.98);
          color: #0f172a;
          border-radius: clamp(18px, 3vw, 26px);
          border: 1px solid rgba(226, 232, 240, 0.9);
          box-shadow: 0 30px 70px rgba(2, 12, 27, 0.55), 0 0 0 1px rgba(255, 255, 255, 0.08);
          overflow: hidden;
        }
        .np-maint-banner {
          background: linear-gradient(135deg, #071e38 0%, #0c3d6c 65%, #0f766e 100%);
          padding: clamp(22px, 4vw, 32px) clamp(18px, 4vw, 32px) clamp(18px, 3.5vw, 26px);
          text-align: center;
          position: relative;
          border-bottom: 3px solid #14b8a6;
        }
        .np-logo-frame {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          padding: 10px 18px;
          border-radius: 16px;
          background: rgba(255, 255, 255, 0.08);
          border: 1px solid rgba(255, 255, 255, 0.16);
          backdrop-filter: blur(8px);
          margin-bottom: 14px;
        }
        .np-logo-img {
          display: block;
          height: clamp(50px, 9vw, 68px);
          width: auto;
          max-width: 220px;
          object-fit: contain;
          border-radius: 8px;
        }
        .np-status-badge {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 6px 14px;
          border-radius: 999px;
          background: rgba(20, 184, 166, 0.16);
          border: 1px solid rgba(45, 212, 191, 0.45);
          color: #ccfbf1;
          font-size: 0.74rem;
          font-weight: 800;
          letter-spacing: 0.08em;
          text-transform: uppercase;
        }
        .np-pulse-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #2dd4bf;
          box-shadow: 0 0 0 0 rgba(45, 212, 191, 0.7);
          animation: npPulse 1.8s infinite;
        }
        @keyframes npPulse {
          0% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(45, 212, 191, 0.7); }
          70% { transform: scale(1); box-shadow: 0 0 0 8px rgba(45, 212, 191, 0); }
          100% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(45, 212, 191, 0); }
        }
        .np-maint-body {
          padding: clamp(22px, 4vw, 34px) clamp(18px, 4vw, 34px);
          text-align: center;
        }
        .np-maint-title {
          margin: 0 0 10px;
          font-size: clamp(1.38rem, 4vw, 2rem);
          font-weight: 800;
          letter-spacing: -0.025em;
          color: #0c3d6c;
          line-height: 1.2;
        }
        .np-maint-desc {
          margin: 0 auto 22px;
          max-width: 520px;
          font-size: clamp(0.88rem, 2.3vw, 0.98rem);
          line-height: 1.65;
          color: #475569;
        }
        .np-progress-track {
          width: 100%;
          height: 6px;
          background: #e2e8f0;
          border-radius: 999px;
          overflow: hidden;
          margin-bottom: 22px;
        }
        .np-progress-bar {
          width: 42%;
          height: 100%;
          border-radius: 999px;
          background: linear-gradient(90deg, #0c3d6c, #0f766e, #14b8a6);
          animation: npSlide 1.9s ease-in-out infinite;
        }
        @keyframes npSlide {
          0% { transform: translateX(-110%); }
          100% { transform: translateX(260%); }
        }
        .np-pill-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 10px;
          margin-bottom: 24px;
          text-align: left;
        }
        .np-pill-item {
          padding: 12px;
          border-radius: 12px;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .np-pill-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
        }
        .np-pill-state {
          font-size: 0.68rem;
          font-weight: 800;
          color: #0f766e;
          background: #ccfbf1;
          padding: 2px 8px;
          border-radius: 999px;
          text-transform: uppercase;
          letter-spacing: 0.04em;
        }
        .np-pill-label {
          font-size: 0.78rem;
          font-weight: 700;
          color: #1e293b;
          line-height: 1.35;
        }
        .np-support-box {
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          border-radius: 16px;
          padding: clamp(14px, 3vw, 20px);
        }
        .np-support-head {
          font-size: 0.82rem;
          font-weight: 800;
          color: #0f172a;
          text-transform: uppercase;
          letter-spacing: 0.06em;
          margin-bottom: 12px;
        }
        .np-cta-row {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 10px;
        }
        .np-cta-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          padding: 12px 16px;
          border-radius: 11px;
          font-size: 0.88rem;
          font-weight: 700;
          text-decoration: none;
          transition: transform 0.16s ease, box-shadow 0.16s ease, opacity 0.16s ease;
          box-sizing: border-box;
          width: 100%;
        }
        .np-cta-btn:active {
          transform: scale(0.98);
        }
        .np-cta-call {
          background: linear-gradient(135deg, #071e38 0%, #0c3d6c 100%);
          color: #ffffff;
          box-shadow: 0 6px 16px rgba(12, 61, 108, 0.24);
        }
        .np-cta-wa {
          background: linear-gradient(135deg, #15803d 0%, #16a34a 100%);
          color: #ffffff;
          box-shadow: 0 6px 16px rgba(22, 163, 74, 0.24);
        }
        .np-mail-row {
          margin-top: 12px;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          font-size: 0.82rem;
          color: #475569;
          flex-wrap: wrap;
        }
        .np-mail-link {
          color: #0c3d6c;
          font-weight: 700;
          text-decoration: none;
        }
        .np-maint-footer {
          padding: 13px 20px;
          background: #f1f5f9;
          border-top: 1px solid #e2e8f0;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          flex-wrap: wrap;
          font-size: 0.76rem;
          color: #64748b;
          font-weight: 600;
        }
        @media (max-width: 640px) {
          .np-pill-grid {
            grid-template-columns: 1fr;
            gap: 8px;
          }
          .np-pill-item {
            flex-direction: row;
            align-items: center;
            justify-content: space-between;
            padding: 10px 12px;
          }
          .np-pill-top {
            order: 2;
          }
          .np-pill-label {
            order: 1;
          }
          .np-cta-row {
            grid-template-columns: 1fr;
          }
          .np-maint-footer {
            justify-content: center;
            text-align: center;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .np-pulse-dot,
          .np-progress-bar {
            animation: none !important;
          }
        }
      `}),r.jsx("div",{className:"np-maint-grid","aria-hidden":"true"}),r.jsxs(v.main,{className:"np-maint-card",variants:n,initial:"hidden",animate:"visible",role:"main","aria-label":"Niyansh Pharma Scheduled Maintenance",children:[r.jsxs("div",{className:"np-maint-banner",children:[r.jsx(v.div,{className:"np-logo-frame",animate:t?void 0:{y:[0,-3,0]},transition:t?void 0:{duration:3.4,repeat:1/0,ease:"easeInOut"},children:r.jsx("img",{src:"/niyansh.gif",alt:"Niyansh Pharma",className:"np-logo-img",onError:e=>{e.currentTarget.dataset.fallbackTried?e.currentTarget.style.display="none":(e.currentTarget.dataset.fallbackTried="1",e.currentTarget.src="/logo-header.png")}})}),r.jsx("div",{children:r.jsxs("span",{className:"np-status-badge",children:[r.jsx("span",{className:"np-pulse-dot"}),"System Upgrade In Progress"]})})]}),r.jsxs("div",{className:"np-maint-body",children:[r.jsx("h1",{className:"np-maint-title",children:"Website Under Maintenance"}),r.jsx("p",{className:"np-maint-desc",children:"We are upgrading our wholesale B2B portal, live ERP inventory sync, and billing systems to serve your pharmacy faster and more reliably. We will be back online shortly."}),r.jsx("div",{className:"np-progress-track","aria-hidden":"true",children:r.jsx("div",{className:"np-progress-bar"})}),r.jsx("div",{className:"np-pill-grid",children:re.map(e=>{const i=e.icon;return r.jsxs("div",{className:"np-pill-item",children:[r.jsxs("div",{className:"np-pill-top",children:[r.jsx(i,{size:16,color:"#0c3d6c"}),r.jsx("span",{className:"np-pill-state",children:e.state})]}),r.jsx("div",{className:"np-pill-label",children:e.label})]},e.label)})}),r.jsxs("div",{className:"np-support-box",children:[r.jsx("div",{className:"np-support-head",children:"Niyansh Pharma • Urgent Orders & Support Desk"}),r.jsxs("div",{className:"np-cta-row",children:[r.jsxs("a",{href:"tel:+919909923130",className:"np-cta-btn np-cta-call",children:[r.jsx(q,{size:16}),r.jsx("span",{children:"Call +91 99099 23130"})]}),r.jsxs("a",{href:"https://wa.me/919909923130",target:"_blank",rel:"noopener noreferrer",className:"np-cta-btn np-cta-wa",children:[r.jsx(F,{size:16}),r.jsx("span",{children:"WhatsApp Support"})]})]}),r.jsxs("div",{className:"np-mail-row",children:[r.jsx(G,{size:14,color:"#64748b"}),r.jsx("span",{children:"Email Desk:"}),r.jsx("a",{href:"mailto:info@niyanshpharma.com",className:"np-mail-link",children:"info@niyanshpharma.com"})]})]})]}),r.jsxs("div",{className:"np-maint-footer",children:[r.jsxs("span",{style:{display:"inline-flex",alignItems:"center",gap:"5px"},children:[r.jsx(Y,{size:13,color:"#0f766e"})," Rajkot, Gujarat • Wholesale Pharma Hub"]}),r.jsx("span",{children:"© 2026 Niyansh Pharma"})]})]})]})}function l(t){return y.lazy(async()=>{try{return await t()}catch(n){const e=String((n==null?void 0:n.message)||n||"");if((e.includes("dynamically imported module")||e.includes("Importing a module script failed")||e.includes("ChunkLoadError")||e.includes("Failed to fetch"))&&typeof window<"u"){const a=Number(sessionStorage.getItem("np_chunk_reload_at")||0);if(Date.now()-a>15e3){if(sessionStorage.setItem("np_chunk_reload_at",String(Date.now())),"caches"in window)try{const o=await caches.keys();await Promise.all(o.map(s=>caches.delete(s)))}catch{}return window.location.reload(),new Promise(()=>{})}}throw n}})}l(()=>c(()=>import("./About-CAyBRtsu.js"),__vite__mapDeps([0,1,2,3,4,5,6,7,8,9])));l(()=>c(()=>import("./Products-DmoOwDYK.js"),__vite__mapDeps([10,1,2,11,12,13,8,14,4,5,6,3,9])));l(()=>c(()=>import("./OurProducts-BtHYOMOh.js"),__vite__mapDeps([15,1,2,11,12,13,8,14,4,5,6,3,9])));l(()=>c(()=>import("./ProductDetail-Dxg0PCCm.js"),__vite__mapDeps([16,1,2,11,12,13,8,14,4,5,6,3,9])));l(()=>c(()=>import("./Contact-Dukbr_UN.js"),__vite__mapDeps([17,1,2,4,5,6,3,8,9])));l(()=>c(()=>import("./Career-CvaPok1A.js"),__vite__mapDeps([18,1,2,4,5,6,3,8,9])));l(()=>c(()=>import("./Partner-BaAAHhKh.js"),__vite__mapDeps([19,1,2,4,5,6,3,8,9])));l(()=>c(()=>import("./Supplier-C_fnCdwo.js"),__vite__mapDeps([20,1,2,4,5,6,3,8,9])));l(()=>c(()=>import("./Manufacturing-BgoNBDl-.js"),__vite__mapDeps([21,1,2,4,5,6,3,8,9])));l(()=>c(()=>import("./QuickOrder-C1oeC1uh.js"),__vite__mapDeps([22,1,2,14,3,23,24,13,25,8,9])));l(()=>c(()=>import("./OutstandingLedger-CSWdsd8q.js"),__vite__mapDeps([26,1,2,14,3,24,27,28,29,8,30,9])));l(()=>c(()=>import("./RetailerDashboard-C7RNpzpk.js"),__vite__mapDeps([31,1,2,13,27,28,29,24,8,30,14,25,5,32,6,23,3,9])));l(()=>c(()=>import("./Cart-BRZSMQRr.js"),__vite__mapDeps([33,1,2,12,23,13,34,25,8,9])));l(()=>c(()=>import("./Checkout-BEm2SZrr.js"),__vite__mapDeps([35,1,2,27,28,29,24,8,12,34,13,25,9,36])));l(()=>c(()=>import("./OrderConfirmation-r7TCV6lJ.js"),__vite__mapDeps([37,1,2,23,32,6,25,24,8,14,9])));l(()=>c(()=>import("./CompanyDirectory-Byo5ICYf.js"),__vite__mapDeps([38,1,2,14,4,5,6,3,8,9])));l(()=>c(()=>import("./CompanyDetail-DRmgdHqt.js"),__vite__mapDeps([39,1,2,14,12,11,13,8,4,5,6,3,9])));l(()=>c(()=>import("./SecurityCheck-CLZInFD1.js"),__vite__mapDeps([40,1,2,8,3])));l(()=>c(()=>import("./PrivacyPolicy-nRiyXYVf.js"),__vite__mapDeps([41,1,2,8])));l(()=>c(()=>import("./DeleteAccount-hBefsLRO.js"),__vite__mapDeps([42,1,2,8,9])));l(()=>c(()=>import("./Admin-CW4qvdiC.js"),__vite__mapDeps([43,1,2,44,45,46,29,3,14,24,8,7,30,32,6,25,23,12,9])));function ae(){return r.jsx(ie,{})}let R=0;const oe=45;let f=null;function se(t=70,n=8,e=.035){try{if(typeof window>"u"||typeof navigator<"u"&&navigator.userActivation&&!navigator.userActivation.hasBeenActive)return;const i=window.AudioContext||window.webkitAudioContext;if(!i||(f||(f=new i),f.state==="suspended"&&f.resume().catch(()=>{}),f.state!=="running"))return;const a=f.createOscillator(),o=f.createGain();a.type="sine",a.frequency.setValueAtTime(t,f.currentTime),o.gain.setValueAtTime(e,f.currentTime),o.gain.exponentialRampToValueAtTime(1e-4,f.currentTime+n/1e3),a.connect(o),o.connect(f.destination),a.start(),a.stop(f.currentTime+n/1e3)}catch{}}function x(t="light"){var o;if(typeof window>"u"||typeof navigator<"u"&&navigator.userActivation&&!navigator.userActivation.hasBeenActive)return;const n=Date.now();if(n-R<oe)return;R=n;let e=[12],i=80;switch(t){case"selection":e=[8],i=95;break;case"light":e=[12],i=85;break;case"medium":e=[22],i=70;break;case"heavy":e=[35],i=60;break;case"success":e=[14,40,20],i=110;break;case"warning":e=[25,45,25],i=65;break;case"error":e=[35,50,35,50,40],i=50;break;default:e=[12]}let a=!1;if("navigator"in window&&typeof((o=window.navigator)==null?void 0:o.vibrate)=="function")try{a=window.navigator.vibrate(e)}catch{a=!1}a||se(i,Array.isArray(e)?e[0]:e,.03)}function ce(){if(typeof window>"u"||window.__NIYANSH_HAPTIC_ENGINE_INITIALIZED__)return;window.__NIYANSH_HAPTIC_ENGINE_INITIALIZED__=!0,window.triggerHaptic=x;const t=["button","a[href]",'input[type="checkbox"]','input[type="radio"]','input[type="button"]','input[type="submit"]',"select",'[role="button"]','[role="tab"]','[role="link"]',"summary",".btn",".admin-tab-chip",".admin-b2b-kpi-chip",".admin-b2b-btn",".brand-pill-card",".pharma-step-card",".product-card",".clickable",".mobile-bottom-nav a",".mobile-bottom-nav button","[data-haptic]"].join(","),n=e=>{var p;if(!e.isTrusted||e.isPrimary===!1||e.button!==void 0&&e.button!==0)return;const i=e.target;if(!i||!(i instanceof Element)||i.matches('input[type="text"], input[type="email"], input[type="password"], input[type="search"], input[type="number"], textarea')&&!i.hasAttribute("data-haptic"))return;const o=i.closest(t);if(!o)return;const s=o.getAttribute("data-haptic");if(s){x(s);return}o.classList.contains("btn-primary")||o.classList.contains("admin-b2b-btn-primary")?x("medium"):o.matches('input[type="checkbox"], input[type="radio"], [role="tab"], .admin-tab-chip')?x("selection"):o.classList.contains("btn-danger")||(p=o.getAttribute("title"))!=null&&p.toLowerCase().includes("delete")?x("heavy"):x("light")};window.addEventListener("pointerdown",n,{passive:!0,capture:!0})}ce();const k="".replace(/\/+$/,"");if(k){const t=window.fetch.bind(window);window.fetch=(...n)=>{const[e,i]=n,a=typeof window<"u"&&(window.location.hostname==="localhost"||window.location.hostname==="127.0.0.1");let o=null;if(typeof e=="string"&&e.startsWith("/api")&&!e.includes(".php")?o=e:typeof Request<"u"&&e instanceof Request&&typeof window<"u"&&e.url.startsWith(window.location.origin+"/api")&&!e.url.includes(".php")&&(o=e.url.replace(window.location.origin,"")),a||!o)return t(e,i);const s=`${k}${o}`;return typeof Request<"u"&&e instanceof Request?t(new Request(s,e)):t(s,i)}}w.createRoot(document.getElementById("root")).render(r.jsx(y.StrictMode,{children:r.jsx(ae,{})}));if(typeof window<"u"&&"serviceWorker"in navigator){let t=!1;navigator.serviceWorker.addEventListener("controllerchange",()=>{if(!t){t=!0;try{const n=Number(sessionStorage.getItem("np_sw_reload_at")||0);if(Date.now()-n<1e4)return;sessionStorage.setItem("np_sw_reload_at",String(Date.now()))}catch{}window.location.reload()}}),window.addEventListener("load",()=>{navigator.serviceWorker.register("/sw.js",{updateViaCache:"none"}).then(n=>{n.update().catch(()=>{}),document.addEventListener("visibilitychange",()=>{document.visibilityState==="visible"&&n.update().catch(()=>{})})}).catch(()=>{})})}export{we as E,ye as S,c as _,ve as a,be as b,he as c,ge as d,_e as e,me as q,xe as u};
