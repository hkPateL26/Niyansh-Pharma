# Niyansh Pharma — GoDaddy MySQL Migration, API Routing & Hero Studio Summary

> **Commit Reference:** `8c72546` (`main` branch) &bull; **CI/CD Workflow:** `.github/workflows/deploy.yml` (Run `#239`)

---

## 1. Root Cause Analysis (Server & Live API Diagnostics)

Before commit `8c72546`, the live storefront (`https://niyanshpharma.com`) was hitting two blocking issues when switching from MongoDB to MySQL on GoDaddy:

| Area | Symptom Observed | Exact Root Cause |
| --- | --- | --- |
| **Live Backend Host** | Products loaded from old MongoDB data; `POST /api/ai/extract-hero-slide` returned HTTP `404` and `"Could not auto-extract text from image"` | `frontend/src/main.jsx` prioritized `https://pharma-bay-two.vercel.app` (stale MongoDB deployment) ahead of same-origin `/api`. Meanwhile, GoDaddy Apache returned `404 Not Found` / `403 Forbidden` on `/api/*` because cPanel **Setup Node.js App** was not yet mounted on `/api` (`~/public_html/api/.htaccess` absent). |
| **GoDaddy Backend Startup Crash** | Node.js backend (`~/backend/server.js`) would crash immediately after `npm install --omit=dev` | Commit `172cc57` removed `mongoose` from `backend/package.json`, yet `backend/routes/syncRoutes.js` still had `const mongoose = require('mongoose');`, and `backend/routes/userRoutes.js` still called `mongoose.isValidObjectId(...)`. |
| **MySQL Model Parity Gaps** | Route calls failing on missing adapter methods or SQL column mismatches | `backend/config/mysqlModel.js` lacked `.deleteOne()`, `.updateOne()`, `.bulkWrite()`, `.aggregate()`, `$exists`, `'payments.0': { $exists: true }`, `$not`, `$text`, and `$meta: 'textScore'` sort handling; `synclogs` table schema (`_id`, `data`) in `backups/niyansh_pharma_mysql.sql` had no dedicated `SyncLog.js` model. |
| **Hero Slider Image Fit & Motion** | Non-16:9 posters showed blurry dark sidebars; static slide text swap | Uploaded square/vertical flyers (`1:1`, `4:3`) relied on CSS `object-fit: contain` + dark blur backdrop inside flexible slide heights instead of exact `16:9` composition and Framer Motion typewriter copy transitions. |

---

## 2. Implemented Fixes & Enhancements

### A. MySQL Backend Stability & Query Adapter (`backend/`)
- **[backend/models/SyncLog.js](../backend/models/SyncLog.js):** Added dedicated MySQL `synclogs` model matching the `(_id VARCHAR(64), data LONGTEXT)` schema with automatic `CREATE TABLE IF NOT EXISTS` guard and 7-day retention pruning.
- **[backend/config/mysqlModel.js](../backend/config/mysqlModel.js):** Implemented `.deleteOne()`, `.updateOne()`, `.bulkWrite()`, `.aggregate()`, dot-path JSON existence checks (`'payments.0': { $exists: true }`), `$exists`, `$not`, `$text` product search fallback, and `{ $meta: 'textScore' }` sort ignoring (with boolean-compatible `TINYINT(1)` `1/0` handling in aggregations).
- **[backend/routes/syncRoutes.js](../backend/routes/syncRoutes.js) & [backend/routes/userRoutes.js](../backend/routes/userRoutes.js):** Removed all leftover `mongoose` imports/calls so `~/backend` starts and runs purely on `mysql2`.
- **[backend/server.js](../backend/server.js):** Guarded `app.listen(...)` with `process.env.NODE_ENV !== 'test' && !process.env.VERCEL` for safe Passenger & serverless execution.

### B. GoDaddy-First API Routing & AI Vision Resilience
- **[frontend/src/main.jsx](../frontend/src/main.jsx):** Prioritized same-origin `/api` (GoDaddy MySQL backend) before failing over to `https://pharma-bay-two.vercel.app` only if Apache returns non-JSON HTML (`404`/`403`) or `502`/`503`/`504` gateway errors.
- **[backend/routes/aiRoutes.js](../backend/routes/aiRoutes.js):**
  - Added `getResolvedGeminiApiKey()` reading `process.env.GEMINI_API_KEY` first, with fallback to MySQL `sitesettings` (`key: 'ai_credentials'`).
  - Added protected Admin endpoints `GET /api/ai/config` (masked status) and `PUT /api/ai/config` (SuperAdmin key storage in MySQL).
  - Surfaced descriptive Gemini API error reasons to Admin UI and prioritized product links (`/products?search=...`) over `/partner` when a banner specifies a product name.

### C. Exact 16:9 Hero Box Generator & Framer Motion Typewriter UI
- **[frontend/src/components/AdminHeroSliderManager.jsx](../frontend/src/components/AdminHeroSliderManager.jsx):**
  - Added `generateHeroBoxImageDataUrl()` (`1280 x 720`, exact `16:9` JPEG <= `290 KB`) sampling outer poster edge colors to blend narrow/square pharma flyers cleanly without dark muddy sidebars.
  - Added **Fit All to 16:9 Box** bulk action, per-slide **16:9 Box** converter, and inline **AI Key** configuration panel.
- **[frontend/src/components/HeroKineticText.jsx](../frontend/src/components/HeroKineticText.jsx), [frontend/src/pages/Home.jsx](../frontend/src/pages/Home.jsx), [frontend/src/components/HeroSlider.jsx](../frontend/src/components/HeroSlider.jsx), & [frontend/src/styles/ui-upgrades.css](../frontend/src/styles/ui-upgrades.css):**
  - Locked `.np-hero-slider-embedded .np-embla-slide` to `aspect-ratio: 16 / 9`.
  - Built zero-CLS `HeroAnimatedHeadline` & `TypewriterSpan` (`framer-motion` `m` + `AnimatePresence` + `useReducedMotion`) so headline highlights type smoothly on slide changes without shifting layout or disturbing search/CTA focus.
  - Added synced `4.8s` slide progress bar, Framer Motion `layoutId` active indicator pill, and smooth `Fade` + compositor settle transitions.

---

## 3. Verification Summary

| Check | Result | Notes |
| --- | --- | --- |
| Backend Syntax & Module Load | Passed | `node -c` across non-`node_modules` `backend/**/*.js` + loading `syncRoutes`, `aiRoutes`, `userRoutes`, `settingRoutes`, `companyRoutes`, `analyticsRoutes`, `ledgerRoutes`, `newsRoutes` cleanly without `mongoose`. |
| MySQL Model Unit Test | Passed | 12 mocked pool queries verifying `'payments.0': { $exists: true }`, `$exists: false`, `$not`, `$text`, `{ $meta: 'textScore' }`, `aggregate`, `bulkWrite`, `deleteOne`. |
| Production Frontend Build | Passed | `npm --prefix frontend run build` built `frontend/dist` (`index-jG05Jwdl.js`, `Admin-3oMLjCed.js`) and synced `dist/products/index.html`. |
| Browser Verification (`1280x800`) | Passed | `.np-hero-slider-embedded` measured `556.31 x 312.93` (`1.7778` = `16:9`), `0` console errors on `/`, uploaded flyer auto-generated `1280x720`, `POST /api/ai/extract-hero-slide` & `PUT /api/settings/banners` returned HTTP `200`. |
| GitHub Actions Deploy (`#239`) | Success | `frontend/dist` (`index-jG05Jwdl.js`) verified live on `https://niyanshpharma.com/`. |

---

## 4. GoDaddy cPanel Checklist (One-Time Server Activation)

Live check on `https://niyanshpharma.com/api/ai/status` and `/api/products?limit=1` after Run `#239` returned Apache `404 Not Found` HTML, confirming Passenger `/api` routing is not yet enabled in GoDaddy cPanel. Complete these steps once in cPanel:

1. **Setup Node.js App (cPanel):**
   - **Node.js Version:** `18` or `20`
   - **Application Mode:** `Production`
   - **Application Root:** `backend`
   - **Application URL:** `api`
   - **Application Startup File:** `server.js`
   - Click **Run NPM Install** and **Start / Restart App**, then verify `~/public_html/api/.htaccess` was generated.
   - *(If keeping `public_html/api/send_chemist_mail.php` active for Apache PHP, ensure Passenger routing does not block `.php` or move PHP mail under a non-Node path.)*

2. **Environment Variables (cPanel Node.js App UI or `~/backend/.env`):**
   - `MYSQL_HOST` = `localhost`
   - `MYSQL_PORT` = `3306`
   - `MYSQL_USER` = `<cpanel_mysql_user>`
   - `MYSQL_PASSWORD` = `<cpanel_mysql_password>`
   - `MYSQL_DATABASE` = `<cpanel_mysql_database>`
   - `JWT_SECRET` = `<your_jwt_secret>`
   - `GEMINI_API_KEY` = `<your_gemini_api_key>` *(can also be saved directly in Admin -> Hero Slider -> **AI Key** once `/api` is live)*

3. **Smoke Test After Enabling cPanel Node.js App:**
   - Open `https://niyanshpharma.com/api/` -> should return JSON `{"status":"ok","message":"Niyansh Pharma API is running..."}`.
   - Open `https://niyanshpharma.com/api/products?limit=1` -> should return JSON products from MySQL instead of Apache `404` HTML.
