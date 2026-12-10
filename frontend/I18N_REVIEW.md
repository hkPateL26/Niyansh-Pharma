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
- All 18 public & B2B routes (`/`, `/products`, `/our-products`, `/companies`, `/about`, `/contact`, `/career`, `/partner`, `/supplier`, `/manufacturing`, `/news`, `/dashboard`, `/quick-order`, `/cart`, `/checkout`, `/order-confirmation`, `/ledger`, `/admin`) and all 17 Admin tabs (`overview`, `traffic`, `chemists`, `orders`, `ledgers`, `products`, `hero-slider`, `shop-by-category`, `sync`, `service-manufacturing`, `service-partner`, `service-supplier`, `service-career`, `manage-admins`, `audit`, `enquiries`, `contact`), plus opened modals (`modal-order-detail`, `modal-manual-ledger`, `modal-add-product`, `modal-import-excel`) are localized and verified in `en`, `gu`, and `hi` with `0` non-allowlisted Latin findings.
- Cold load of `/` in `hi` and `gu` applies `document.title` and `<html lang>` synchronously before first paint in `frontend/index.html` (no English title flash).
- Any un-opened interactive dialogs triggered only by live server mutations (e.g., `AdminDispatchModal`, `Hero Slider Add/Edit`, browser-native `confirm()` / `alert()` edge prompts, and API-returned error strings) are listed above or rely on server/runtime responses.

## 4. Glossary Reference
All standardized Gujarati (`gu`) and Hindi (`hi`) pharma-business terms are documented in [glossary.md](file:///d:/Movies%20and%20Web%20se/niyansh/frontend/src/locales/glossary.md).
