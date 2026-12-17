# Niyansh Pharma — Complete UI/UX & Architecture Master Kundli

> **Source Codebase:** `d:\Movies and Web se\niyansh`  
> **Target Mobile App:** `D:\Movies and Web se\niyansh-mobile` (React Native + Expo)  
> **Live Production API:** `https://niyanshpharma.com/api`

---

## 1. Exact UI/UX Design System & Color Combination (Light Mode + Dark Mode)

Extracted directly from `frontend/src/index.css`, `frontend/src/styles/ui-upgrades.css`, and `frontend/src/context/ThemeContext.jsx`.

### 1.1 Brand & Semantic Color Tokens
| Token Name | Light Mode Hex / Value | Dark Mode Hex / Value | Usage |
|---|---|---|---|
| `--primary-navy` | `#07223B` | `#07223B` (surface `#07111e`) | Top bars, hero gradients, dark headers |
| `--corporate-blue` | `#0A365C` | `#0A365C` | Corporate sections, secondary headers |
| `--primary-blue` | `#0A365C` (`rgb: 10, 54, 92`) | `#38bdf8` | Headings, active links, primary focus |
| `--accent-blue` | `#155E95` | `#60a5fa` | Focus rings, secondary highlights |
| `--pharma-teal` / `--accent-green` / `--secondary-green` | `#0F766E` (`rgb: 15, 118, 110`) | `#2dd4bf` | Primary CTAs, active tabs, PTR highlights |
| `--pharma-teal-bright` / `--accent-green-hover` | `#0D9488` | `#14b8a6` | Hover/pressed teal states |
| `--pharma-amber` | `#B45309` | `#B45309` / `#F59E0B` | Scheme badges, pending KYC/payment warnings |
| Success (Status/Buttons) | `#059669` → `#10b981` | `#059669` / `#34d399` | Approved, In Stock, Cleared, WhatsApp CTAs |
| Danger (Status/Hold) | `#DC2626` | `#EF4444` | Out of Stock, Rejected, Billing Hold, Delete |

### 1.2 Background Surfaces & Text Hierarchy
| Token Name | Light Mode | Dark Mode (`[data-theme="dark"]`, `.dark`, `.dark-theme`) |
|---|---|---|
| `--bg-main` | `#F6F8FA` | `#07111e` |
| `--bg-surface` | `#FFFFFF` | `#0c1727` |
| `--bg-surface-elevated` | `#FFFFFF` | `#112036` |
| `--bg-surface-alt` | `#EEF2F7` | `#13233b` |
| `--bg-card` | `#FFFFFF` | `#0e1a2b` |
| `--bg-card-hover` | `#F8FAFC` | `#14253d` |
| `--bg-input` | `#FFFFFF` | `#0a1422` |
| `--bg-corporate-light` | `#F3F6FA` | `#0f1c2e` |
| `--text-dark` (Headings/Primary) | `#0F172A` | `#f8fafc` |
| `--text-medium` (Body) | `#334155` | `#cbd5e1` |
| `--text-light` (Muted) | `#64748B` | `#94a3b8` |
| `--text-secondary` | `#475569` | `#cbd5e1` |
| `--text-white` (Inverted) | `#FFFFFF` | `#ffffff` |
| `meta[name="theme-color"]` | `#ffffff` | `#07111e` |

### 1.3 Borders, Shadows, Gradients & Glassmorphism
- **Borders:**
  - Light: `--border-light: #DCE3EC`, `--border-medium: #C5D0DF`, `--border-subtle: #EBF0F5`
  - Dark: `--border-light: #1e3148`, `--border-medium: #2c435f`, `--border-subtle: #152438`
- **Shadows:**
  - Light: `--card-shadow: 0 1px 3px rgba(7, 34, 59, 0.05), 0 4px 12px rgba(7, 34, 59, 0.03)` | `--card-shadow-hover: 0 8px 20px rgba(7, 34, 59, 0.08)` | `--header-shadow: 0 2px 10px rgba(7, 34, 59, 0.06)`
  - Dark: `--card-shadow: 0 4px 16px rgba(0, 0, 0, 0.35)` | `--card-shadow-hover: 0 12px 28px rgba(0, 0, 0, 0.5)` | `--header-shadow: 0 4px 20px rgba(0, 0, 0, 0.45)`
- **Gradients & Glassmorphism:**
  - Hero / Footer Dark Gradient: `linear-gradient(180deg, #091322 0%, #040810 100%)` and `linear-gradient(160deg, #0f172a 0%, #091322 100%)`
  - Accent Teal-Blue Gradient: `linear-gradient(135deg, #2dd4bf, #38bdf8)` / `linear-gradient(90deg, #2dd4bf 0%, #38bdf8 100%)`
  - Success CTA Gradient: `linear-gradient(135deg, #059669 0%, #10b981 100%)`
  - Modal Backdrop Glassmorphism: `rgba(8, 17, 31, 0.56)` with `backdrop-filter: blur(6px)`

### 1.4 Border-Radius Scale
- `2px`–`4px`: Scrollbars, progress bars, inline badges
- `8px`: Compact badges, icon boxes, inputs, secondary buttons
- `10px` (`--border-radius`): Standard cards, modals, buttons
- `14px`–`16px`–`18px`: Elevated cards, Command Palette, featured containers
- `20px`: Pill buttons (`.admin-nav-pill`)
- `999px` / `50%`: Filter chips, status pills, circular avatars/FABs

### 1.5 Typography Scale
- **Headings (`--font-family-headings`):** `'Plus Jakarta Sans', 'Noto Sans Gujarati', 'Noto Sans Devanagari', sans-serif` (weight `700`–`800`)
- **Body (`--font-family-body`):** `'IBM Plex Sans', 'Noto Sans Gujarati', 'Noto Sans Devanagari', sans-serif` (line-height `1.6`; `1.65` for `gu`, `1.68` for `hi`)
- **Monospace (`--font-family-mono`):** `'JetBrains Mono', ui-monospace, SFMono-Regular, monospace` (SKUs, batch codes, tracking IDs, prices)
- **Key Sizes:** Section Title `1.95rem` (`800`, `-0.025em`), Card Title `1.05rem` (`700`), Body `0.88rem`–`1rem`, Badges/Labels `0.70rem`–`0.78rem`, Coarse touch inputs `16px` (prevents iOS/Android auto-zoom).

---

## 2. Portal 1 (Public Storefront & B2B Chemist) — Screen-by-Screen Map

| Screen / Component | Top-to-Bottom Layout | Guest vs Approved Chemist | Interactive States & Modals |
|---|---|---|---|
| **Global Shell** (`Header`, `TopBar`, `MobileBottomNav`, `Footer`) | TopBar (contact/support) → Header (Logo, Nav links, Search, Language `EN/GU/HI`, Theme Toggle, Cart badge, Chemist Portal/Login button) → `MobileBottomNav` (PWA standalone) → `Footer` | Guests see "Chemist Login"; Chemists see Shop Name, Dashboard, Quick Order, Ledger, Logout | `CommandPalette` (`Cmd+K`), `EnquiryCartModal`, `AuthModal`, `FloatingOrderWidget`, `AIAssistant`, `InstallAppBanner` |
| **Home** (`/`) | 1. Hero Section + `HeroSlider` (Embla carousel) + direct Medicine/Salt/Company Search Bar<br>2. `NewsTicker` + `NewLaunchSpotlight`<br>3. **Shop By Category** grid (Pharma, OTC, Injectables, Surgical)<br>4. **Why Choose Niyansh Pharma** (3×2 spec matrix)<br>5. **Easy Ordering Process** (4 steps)<br>6. **B2B Procurement Action Band** (Quick Order + WhatsApp Order)<br>7. **Our Brand Network** (dual counter-flow brand marquees) | Guests can browse & search; Quick Order / PTR actions prompt login | Pull-to-refresh (`PullToRefreshShell`), Framer Motion `EnterpriseReveal` / `SplitWordReveal` |
| **Products / OurProducts** (`/products`, `/our-products`) | Search bar + Multi-filter sidebar/drawer (Company, Category, Brand, Form, Price range, In-Stock, Sort) → Product Grid (`ProductCard` with `WatermarkedImage`, form/company, scheme badge, stock pill) → Pagination | **Guest:** Sees **MRP** only + "Login for PTR" prompt.<br>**Chemist:** Unlocks **Wholesale PTR**, **Margin %**, and **Add to Cart** | `SkeletonLoader` while fetching, instant URL query sync, `EnquiryCartModal` |
| **ProductDetail** (`/products/:id`) | Breadcrumb → `WatermarkedImage` gallery → Title, Company, Composition, Strength, Packing, HSN, Quality Specs → Pricing box → Uses, Storage, Warnings, Description → Quantity + Add to Cart | **Guest:** MRP only; PTR & Add to Cart gated.<br>**Chemist:** PTR, MRP, Margin %, GST %, Scheme bonus (`10+1`) + Add to Cart | Toast confirmation (`sonner`), live stock badge |
| **CompanyDirectory & Detail** (`/companies`, `/companies/:id`) | Search + Category filter → Verified Manufacturer cards (Logo, Location, Product/In-Stock counts) → Detail page shows company profile + its product catalog | Same MRP (Guest) vs PTR/Cart (Chemist) rule on company products | SEO meta injection, link to `/products?company=...` |
| **AuthModal** (`AuthModal.jsx`) | Mode tabs (`Login` / `KYC Register` / `Forgot Password`)<br>• **Register Step 1:** `companyName`, `name`, `phone` (10d), `email`, `password`<br>• **Register Step 2:** `gstin` (auto-derives PAN), `pan` + `panDoc`*, `drugLicense1` + `drugLicense1Doc`*, `drugLicense2` + `drugLicense2Doc`*, `gstinDoc` (PDF/JPG/PNG ≤ 5 MB) | Public entry point | Pending Approval confirmation view; 3-step Email OTP Forgot Password (`forgot-password` → `verify-reset-code` → `reset-password`); 403 `pending` / `rejected` states |
| **QuickOrder** (`/quick-order`, `/order`) | **ProtectedRoute.** Top summary bar (Total SKUs, Boxes, Taxable Subtotal, GST, Grand Total) → Table/Grid toggle with search & company filter → Inline qty steppers → Sticky mobile bottom bar | **Chemist Only** (redirects Guest to Login) | Export Excel (`xlsx`), Print/PDF Wholesale Estimate (`invoiceTemplate.js`), Send to Cart / Checkout, WhatsApp Order |
| **Cart & Checkout** (`/cart`, `/checkout`) | **Cart:** Line items, PTR, GST, scheme bonus units, MOQ warnings, ₹10,000 free-delivery progress bar.<br>**Checkout:** Saved/editable Shop & DL/GSTIN form → `MapLocationPicker` (Leaflet GPS pin) → Dispatch mode (`Cold-Chain` ₹150 / `Express Courier` ₹120 / `Rajkot Self-Pickup` ₹0) → Payment (`Credit Terms 21 Days`, `Cash on Delivery`, `Online UPI/NEFT/Cheque`) | **Chemist Only** (`ProtectedRoute`) | `PaymentGatewayModal`: fetches `/api/settings/payment`, renders UPI QR (`qrcode`) + `upi://pay` link, compresses proof ≤ 500 KB to `/api/users/upload-doc`, captures UTR/Cheque details |
| **OrderConfirmation** (`/order-confirmation/:orderNumber`) | Confirmation banner, `AnimatedOrderTracker` (`Booked → Confirmed → Dispatched → Delivered`), Tracking ID copy, Dispatch details (Courier/LR/Transport/In-Person), Itemized GST summary | **Chemist Only** | Print Invoice, WhatsApp summary, Cancel Order (`PUT /api/orders/:id/cancel` allowed **only** while `Booked`) |
| **RetailerDashboard** (`/dashboard`, `/portal`, `/my-orders`) | KPI summary → `RetailerAnalyticsPanel` (6-month Recharts order & credit charts) → 3 Tabs: **Orders** (list + Reorder + Live Tracking modal), **Invoices** (Printable invoices + Pay Now), **Schemes** (active trade schemes) | **Chemist Only** | `OrderTrackingModal`, `PaymentGatewayModal`, 1-click Reorder to Cart |
| **OutstandingLedger** (`/ledger`, `/outstanding`) | Summary cards (`totalBilled`, `totalPaid`, `outstandingBalance`, `creditLimit`, `isBillingHold` alert) → Invoice-wise balance list → Payment history (`Cleared`, `Pending Verification`, `In Clearing`, `Bounced`, `Rejected`) | **Chemist Only** | Submit Payment (`PaymentGatewayModal` → `POST /api/ledger/payment`), Statement download/send |
| **AIAssistant** (`AIAssistant.jsx`) | Floating FAB → Expandable multilingual chat drawer (`POST /api/ai/chat-stream` SSE) with saved session history | **Guest:** General pharma/catalog answers.<br>**Chemist:** Unlocks live PTR, order status & ledger lookups | Streaming `status` / `delta` / `done` events, clickable product cards with Add to Cart |
| **Corporate Pages** (`/about`, `/contact`, `/career`, `/partner`, `/supplier`, `/manufacturing`) | Informational sections + enquiry forms (`Contact`, `Partner`, `Supplier`, `Career` resume upload) | Public | Rate-limited (`25 req / 15 min`), toast feedback |

---

## 3. Portal 2 (Admin & SuperAdmin Console) — Tab-by-Tab Map

Route: `/admin` & `/admin/*` ([Admin.jsx](file:///d:/Movies%20and%20Web%20se/niyansh/frontend/src/pages/Admin.jsx)), separate JWT session (`niyansh_admin_token`), sound alerts for new orders/registrations.

| Tab ID | Purpose & UI | Key Actions, Modals & Permission Gate |
|---|---|---|
| `overview` | KPI cards (Orders, Revenue, Chemists, Products, Pending Queues) + quick navigation | Accessible to all authenticated `admin` / `superadmin` |
| `traffic` | Live visitor analytics (`GET /api/analytics/live`), path/country/device logs, CSV export, clear logs | `adminOnly` |
| `chemists` | `AdminChemistApprovals`: Search, status filter (`All/pending/approved/rejected`), KYC doc preview modal (PAN, GST, Form 20, Form 21) | **Approve** (`POST /chemists/:id/approve`), **Reject** with reason (`POST /chemists/:id/reject`), **Resend Credentials**, Delete. Gate: `superadmin` or `canManageEnquiries` / `canManageOrders` |
| `orders` | Order table/cards, status filter, tracking ID generator, itemized view | **Update Status** (`PUT /api/orders/:id/status`), **`AdminDispatchModal`** (3 modes: `in_person`, `courier`, `transport` + bilty/LR/tracking), **`WhatsAppTemplateModal`** (`POST /api/orders/:id/send-whatsapp`). Gate: `canManageOrders` |
| `ledgers` | Retailer ledger table + `AdminPaymentVerificationQueue` (pending UTR/cheque proofs) | **Verify Payment** (`PUT /api/ledger/:mobile/payments/:id/verify` → `clear` / `bounce` with fee / `reject`), **Toggle Billing Hold** (`PUT /api/ledger/:mobile/hold`). Gate: `canManageLedgers` |
| `products` | Virtualized product table (`@tanstack/react-virtual`) + card view, custom field definitions, bulk Excel/JSON import, Cloudinary unlinked image matcher, AI image analyzer | Create/Edit/Delete (`canManageProducts`, `canDeleteProducts`, `canBulkImport`, `canClearDatabase`), `AdminProductAIReview` |
| `companies` | Manufacturer directory CRUD + verified/published toggles | `canManageCompanies` |
| `hero-slider` | `AdminHeroSliderManager`: Upload/reorder hero banners, AI outpaint/extract slide | `adminOnly` |
| `shop-by-category` | `AdminShopByCategoryManager`: Configure Home category cards, images, links, CTA text | `adminOnly` |
| `sync` | ERP Sync status (`Prompt Stock` CSV daemon), unmatched SKU resolver, manual sync trigger | `adminOnly` |
| `service-manufacturing`, `service-partner`, `service-supplier`, `service-career` | `AdminServicesHub` & Career applications table with status updates & email reply (`POST /:id/reply-email`) | `canManageEnquiries` / `adminOnly` |
| `enquiries` | Contact & Cart Quote enquiries table + email reply modal | `canManageEnquiries` |
| `contact` | Hub address, phone, WhatsApp, payment UPI/bank settings, email SMTP config & test, `AdminAISettings` (Gemini toggle, custom instructions, knowledge docs, AI analytics) | `adminOnly` (`PUT /api/ai/config` requires `superadmin`) |
| `manage-admins` | Sub-admin CRUD, 9-permission checkbox matrix, resend credentials, role/active filter | **`superadmin` ONLY** |
| `audit` | Immutable security & audit log viewer, export, cleanup | **`superadmin` ONLY** |

---

## 4. Complete Technical & API Architecture

- **Auth & Session:** JWT Bearer (`jsonwebtoken`, `bcryptjs`).
  - Login: `POST /api/users/login` (`{ email, password, portal }`)
  - Google OAuth: `POST /api/users/google-auth` (`{ idToken | accessToken }` → `{ isNewUser, token, user | googleProfile }`)
  - KYC Upload: `POST /api/users/upload-doc` (`multipart/form-data` `file` ≤ 5 MB → `{ url, dataUrl, filename }`)
  - Register: `POST /api/users/register` (creates `role: 'retailer'`, `isApproved: false`, `status: 'pending'`; accepts `googleId`)
  - Password Reset: `POST /api/users/forgot-password` → `/verify-reset-code` → `/reset-password`
  - Session/Profile: `GET /api/users/validate-session`, `GET/PUT /api/users/profile`
- **Cart & Pricing Math (`useCartStore` + `cartPricing.js` + `pricing.js`):**
  - `effectiveMrp = mrp || ptr`; `effectivePtr = ptr || round(mrp * 0.70)`; `margin% = round(((mrp - ptr) / mrp) * 100)`.
  - `lineSubtotal = round2(unitPrice * totalUnits)`; `lineGst = round2(lineSubtotal * gstRate / 100)`; `cgst = sgst = totalGst / 2`.
  - Scheme `X+Y`: `Math.floor(qty / X) * Y` bonus units. Free delivery threshold: `₹10,000`.
- **MySQL Tables (`backend/config/ensureSchema.js`):**
  `users`, `products`, `companies`, `orders`, `ledgers`, `enquiries`, `careers`, `newsupdates`, `sitesettings`, `customfielddefs`, `auditlogs`, `chatsessions`, `visitorlogs`, `synclogs`, `aiquerylogs`.
- **Core `/api/*` Endpoints:**
  - `/api/products` (`GET /`, `GET /:id`, `GET /meta/filters`, `GET /stats`, Admin CRUD + `/bulk`)
  - `/api/companies` (`GET /`, `GET /:id`, `GET /categories`, Admin CRUD)
  - `/api/orders` (`POST /`, `GET /`, `GET /:id`, `PUT /:id/cancel`, Admin `PUT /:id/status`, `POST /:id/generate-tracking`, `POST /:id/send-whatsapp`)
  - `/api/ledger` (`GET /:mobile`, `POST /payment`, `POST /send-statement`, Admin `GET /`, `GET /pending-payments`, `PUT /:mobile/payments/:paymentId/verify`, `PUT /:mobile/hold`)
  - `/api/settings` (`GET/PUT /contact`, `/payment`, `/banners`, `/home-content`, `/new-launch`, `/email-config`)
  - `/api/ai` (`POST /chat`, `POST /chat-stream`, `GET/DELETE /history/*`, Admin `/config`, `/admin/analytics`)
  - `/api/enquiries`, `/api/careers`, `/api/news`, `/api/analytics`, `/api/audit`, `/api/sync`.

---

## 5. Website-to-Mobile Translation Rules

| Web Pattern | Native Mobile Equivalent (Android / iOS) | Brand & UX Rule |
|---|---|---|
| `Header` + `TopBar` + `CommandPalette` | Compact `#07223B` Safe-Area Header (Logo + Language Pill + Theme Toggle) + Rounded Search Bar | Never cram nav links into header; use 5-tab bottom bar (`Home`, `Catalog`, `Order`, `Ledger`, `Profile`) |
| `HeroSlider` & Action Band | `LinearGradient` (`#07223B → #0A365C → #0F766E`) Hero Card + `Reanimated` `FadeInDown` + horizontal `FlashList` banners | Keep full-label CTAs (`flexShrink: 0`, `PlusJakartaSans`, `allowFontScaling={false}` on compact pills) |
| `ProductCard` & `Products` Grid | `@shopify/flash-list` 2-column grid + `expo-image` + Material 3 `Surface` & `TouchableRipple` + `@gorhom/bottom-sheet` Filter Sheet | Guests see **MRP** + `"Login for PTR"`; Chemists see **PTR**, **MRP**, **Margin %**, **Stock**, **Scheme** |
| `AuthModal` (Login / KYC / OTP) | Dedicated Auth/Profile flow with `expo-secure-store` JWT, `expo-auth-session` Google Sign-In, `expo-image-picker` + `expo-document-picker` for 4 KYC docs, T&C modal, and 24-hour approval popup | Auto-fill `name` & `email` on Google new user; handle 403 `pending` & `rejected` cleanly |
| `QuickOrder` Wide Table | Card-based order rows with inline `- / qty / +` steppers, scheme bonus pill, sticky bottom summary bar + WhatsApp/PDF share sheet | Replace wide multi-column HTML tables with scannable 2-line cards |
| `Checkout` + `MapLocationPicker` + `PaymentGatewayModal` | Stepper checkout → `expo-location` / `react-native-maps` pin → `upi://pay` deep link + QR (`react-native-svg`) + camera/gallery UTR proof upload | Compress proof images before `/api/users/upload-doc` |
| `RetailerDashboard` & `OutstandingLedger` | Segmented tabs (`Orders`, `Invoices`, `Schemes`, `Ledger`) + native charts + `AnimatedOrderTracker` vertical timeline + native Share/PDF invoice | Gate behind `isAuthenticated`; show `isBillingHold` alert prominently |
| `Admin.jsx` Tables & Modals | Separate Admin quick-actions drawer/stack (role-gated) using card queues for KYC Approvals, Payment Verification, and Dispatch Bottom Sheet | Replace desktop hover menus & virtualized tables with swipeable/filterable mobile queues |
