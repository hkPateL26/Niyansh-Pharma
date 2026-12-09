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

## 3. Remaining Granular Admin Strings
- `Admin.jsx` navigation sidebar, login screen, overview KPIs, and `Admin*` subcomponents (`AdminChemistApprovals`, `AdminHeroSliderManager`, `AdminAISettings`, `AdminDispatchModal`, `AdminPaymentVerificationQueue`, `AdminServicesHub`) are localized.
- Deep secondary modals and sub-tables inside `Admin.jsx` (e.g., `AdminShopByCategoryManager.jsx`, `AdminProductAIReview.jsx`, and granular tab-body labels inside `Admin.jsx`) can be extracted into `src/locales/{lng}/admin.json` in a follow-up pass.

## 4. Glossary Reference
All standardized Gujarati (`gu`) and Hindi (`hi`) pharma-business terms are documented in [glossary.md](file:///d:/Movies%20and%20Web%20se/niyansh/frontend/src/locales/glossary.md).
