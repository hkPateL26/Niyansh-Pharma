# Niyansh Pharma — i18n Review & Future Work

## 1. Future Backend / Database Work (Deferred)
Per project scope, API/database fields remain English-only on the backend for now. The following items require backend schema/API localization in a future phase:
- `products.description`, `products.uses`, `products.keyFeatures`, `products.storageInstructions`, `products.warnings`, `products.seoTitle`, `products.seoDescription`
- `companies.description`, `companies.specialties`
- `newsupdates.title`, `newsupdates.content`
- `customfielddefs.label`, `customfielddefs.options`
- `sitesettings` dynamic hero slider headlines/subtitles and announcement banners
- `backend/utils/emailTemplates.js` (transactional order, approval, and OTP email templates)
- Free-text admin/user entries (`orders.notes`, `users.rejectionReason`, `users.billingHoldReason`, `enquiries.reply`)

## 2. Pharma & Legal Identifiers (Intentionally Kept in English)
- Medicine/brand names, salt compositions, dosages, and units (`mg`, `ml`, `mcg`, `IU`)
- Batch numbers, HSN codes (`3004`), `GSTIN`, `PAN`, Drug License numbers (`20B`/`21B`), `FSSAI` license numbers
- Certifications (`WHO-GMP`, `FDCA`, `ISO`)
- Company legal name (`Niyansh Pharma`) and developer credit (`H2six`)

## 3. Verification Notes & Remaining Items
- All public routes, B2B routes (`/dashboard`, `/quick-order`, `/cart`, `/checkout`, `/order-confirmation`, `/ledger`), `Admin.jsx` tabs (`overview`, `orders`, `ledgers`, `products`, `chemists`, `enquiries`, `careers`, `contact`, `sync`), and `Admin*` subcomponents (`AdminChemistApprovals`, `AdminHeroSliderManager`, `AdminAISettings`, `AdminDispatchModal`, `AdminPaymentVerificationQueue`, `AdminServicesHub`, `AdminShopByCategoryManager`, `AdminProductAIReview`) are localized and verified in `en`, `gu`, and `hi`.
- On cold load of `/` in `hi` (`?lang=hi`), `document.title` briefly shows the static `index.html` English `<title>` until `hi/common.json` resolves asynchronously (subsequent route changes update synchronously).
- Deep secondary Admin modals (e.g., manual ledger payment entry, bulk Excel import dialog) were not opened during automated modal sweeps and may still contain minor English helper labels.

## 4. Glossary Reference
All standardized Gujarati (`gu`) and Hindi (`hi`) pharma-business terms are documented in [glossary.md](file:///d:/Movies%20and%20Web%20se/niyansh/frontend/src/locales/glossary.md).
