const crypto = require('crypto');
const Product = require('../models/Product');
const { cleanStringField } = require('./productSanitizer');

const UNVERIFIED_PRODUCT_MESSAGE =
  'Product information could not be verified. Please enter or verify the details manually.';

const ALLOWED_DOSAGE_FORMS = [
  'Tablet',
  'Capsule',
  'Syrup',
  'Suspension',
  'Injection',
  'IV Fluid',
  'Drops',
  'Cream',
  'Ointment',
  'Gel',
  'Lotion',
  'Spray',
  'Powder',
  'Inhaler',
  'Soap',
  'Solution',
  'Granules',
  'Suppository',
  'Surgical & Device',
];

const DOSAGE_OR_SELF_MED_PATTERNS = [
  /\b(take|consume|administer|swallow|inject)\s+\d+(\.\d+)?\s*(mg|mcg|ml|tablet|tablets|capsule|capsules|drops|times\s+a\s+day|daily|twice|thrice)\b/gi,
  /\b(recommended\s+dose|usual\s+dose|dosage\s+regimen|adult\s+dose|pediatric\s+dose)\s*[:\-]?[^.;\n]*/gi,
  /\b(self[- ]?medicate|without\s+consulting\s+(a\s+)?doctor\s+take)\b/gi,
];

function escapeRegexChars(str) {
  return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseJsonObjectSafe(rawText) {
  if (!rawText || typeof rawText !== 'string') return null;
  const cleaned = rawText.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/i, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch (_) {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]);
    } catch (__) {
      return null;
    }
  }
}

function sanitizeMedicalText(text, maxLen = 1000) {
  if (!text || typeof text !== 'string') return '';
  let clean = text.replace(/\s+/g, ' ').trim();
  for (const rx of DOSAGE_OR_SELF_MED_PATTERNS) {
    clean = clean.replace(rx, '').replace(/\s+/g, ' ').trim();
  }
  return clean.slice(0, maxLen).trim();
}

function sanitizeStringArray(arr, maxItems = 8, maxLen = 220) {
  if (!Array.isArray(arr)) return [];
  const seen = new Set();
  const out = [];
  for (const item of arr) {
    const s = sanitizeMedicalText(String(item || ''), maxLen);
    if (!s || s.length < 3) continue;
    const key = s.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
    if (out.length >= maxItems) break;
  }
  return out;
}

function normalizeDosageForm(rawForm) {
  const clean = cleanStringField(rawForm, '');
  if (!clean) return '';
  const lower = clean.toLowerCase();
  const matched = ALLOWED_DOSAGE_FORMS.find((f) => f.toLowerCase() === lower);
  if (matched) return matched;
  if (/\b(tab|tabs|tablet|tablets)\b/i.test(lower)) return 'Tablet';
  if (/\b(cap|caps|capsule|capsules)\b/i.test(lower)) return 'Capsule';
  if (/\b(syp|syrup)\b/i.test(lower)) return 'Syrup';
  if (/\b(susp|suspension)\b/i.test(lower)) return 'Suspension';
  if (/\b(inj|injection|vial|ampoule)\b/i.test(lower)) return 'Injection';
  if (/\b(iv\s*fluid|infusion)\b/i.test(lower)) return 'IV Fluid';
  if (/\b(drop|drops)\b/i.test(lower)) return 'Drops';
  if (/\b(cream)\b/i.test(lower)) return 'Cream';
  if (/\b(oint|ointment)\b/i.test(lower)) return 'Ointment';
  if (/\b(gel)\b/i.test(lower)) return 'Gel';
  if (/\b(lotion)\b/i.test(lower)) return 'Lotion';
  if (/\b(spray)\b/i.test(lower)) return 'Spray';
  if (/\b(powder|sachet)\b/i.test(lower)) return 'Powder';
  if (/\b(inhaler|rotacap|respule)\b/i.test(lower)) return 'Inhaler';
  if (/\b(soap|bar)\b/i.test(lower)) return 'Soap';
  return clean.slice(0, 60);
}

function normalizeConfidenceLevel(val, fallback = 'low') {
  const v = String(val || '').trim().toLowerCase();
  if (v === 'high' || v === 'medium' || v === 'low' || v === 'uncertain' || v === 'missing') {
    return v;
  }
  return fallback;
}

function computeImageHash(base64) {
  if (!base64 || typeof base64 !== 'string') return '';
  try {
    return crypto.createHash('sha256').update(Buffer.from(base64, 'base64')).digest('hex');
  } catch (_) {
    return crypto.createHash('sha256').update(base64).digest('hex');
  }
}

function normalizeVariantsList(rawVariants = [], catalogVariants = []) {
  const combined = [];
  const seen = new Set();

  const pushVariant = (v, defaultSource = 'verified_reference') => {
    if (!v || typeof v !== 'object') return;
    const strength = cleanStringField(v.strength, '').slice(0, 80);
    const dosageForm = normalizeDosageForm(v.dosageForm || v.form || '');
    const packSize = cleanStringField(v.packSize || v.packing, '').slice(0, 80);
    const labelParts = [strength, dosageForm, packSize].filter(Boolean);
    const label = cleanStringField(v.label, labelParts.join(' • ')).slice(0, 140);
    if (!label && !strength && !packSize) return;

    const dedupeKey = `${(strength || '').toLowerCase()}|${(dosageForm || '').toLowerCase()}|${(packSize || '').toLowerCase()}|${(label || '').toLowerCase()}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);

    const isVerified = v.verified === true && v.needsVerification !== true;
    combined.push({
      label: label || [strength, dosageForm].filter(Boolean).join(' '),
      strength,
      dosageForm,
      packSize,
      verified: isVerified,
      needsVerification: !isVerified,
      source: cleanStringField(v.source, defaultSource).slice(0, 80),
      note: sanitizeMedicalText(v.note || '', 160),
      linkedProductId: v.linkedProductId ? String(v.linkedProductId) : '',
      linkedSku: v.linkedSku ? String(v.linkedSku) : '',
    });
  };

  for (const cv of Array.isArray(catalogVariants) ? catalogVariants : []) {
    pushVariant(cv, 'existing_catalog');
  }
  for (const rv of Array.isArray(rawVariants) ? rawVariants : []) {
    pushVariant(rv, 'verified_reference');
  }

  return combined.slice(0, 12);
}

/**
 * Find potential duplicate products & genuine catalog variants sharing the same brand or active salt.
 */
async function findCatalogContext({ productName, brandName, composition, imageHash, currentProductId }) {
  const duplicateCandidates = [];
  const catalogVariants = [];

  try {
    const cleanName = cleanStringField(productName, '');
    const cleanBrand = cleanStringField(brandName, '');
    const cleanComp = cleanStringField(composition, '');

    const orClauses = [];
    if (cleanName) {
      const tokens = cleanName
        .split(/[\s,/()-]+/)
        .map((t) => t.trim())
        .filter((t) => t.length >= 3 && !/^(tab|tabs|tablet|tablets|cap|caps|capsule|capsules|syrup|inj|injection|mg|ml|ip|usp|bp)$/i.test(t));
      if (tokens[0]) {
        orClauses.push({ name: { $regex: escapeRegexChars(tokens[0]), $options: 'i' } });
        orClauses.push({ brand: { $regex: escapeRegexChars(tokens[0]), $options: 'i' } });
      }
    }
    if (cleanBrand && cleanBrand.length >= 3) {
      orClauses.push({ brand: { $regex: escapeRegexChars(cleanBrand.split(/\s+/)[0]), $options: 'i' } });
    }
    if (cleanComp && cleanComp.length >= 4) {
      const primarySalt = cleanComp.split(/[+,(\d]/)[0].trim();
      if (primarySalt.length >= 4) {
        orClauses.push({ composition: { $regex: escapeRegexChars(primarySalt), $options: 'i' } });
      }
    }

    let candidates = [];
    if (orClauses.length > 0) {
      candidates = await Product.find({ $or: orClauses })
        .select('_id name brand company category subCategory sku form packing composition strength mrp price isActive imageUrl imageHashes')
        .limit(20)
        .lean();
    }

    // Check imageHash duplicate separately if no text match or to always catch identical image re-uploads
    if (imageHash) {
      const hashMatches = await Product.find({ imageHashes: { $regex: imageHash } })
        .select('_id name brand company sku form packing composition strength isActive imageUrl')
        .limit(5)
        .lean();
      const seenIds = new Set(candidates.map((c) => String(c._id)));
      for (const hm of hashMatches) {
        if (!seenIds.has(String(hm._id))) {
          candidates.unshift({ ...hm, _matchedByHash: true });
        }
      }
    }

    const lowerName = cleanName.toLowerCase();
    for (const c of candidates) {
      if (currentProductId && String(c._id) === String(currentProductId)) continue;

      const cNameLower = String(c.name || '').trim().toLowerCase();
      const isExactName = Boolean(lowerName && cNameLower === lowerName);
      const isStrongNameMatch = Boolean(
        lowerName &&
        cNameLower &&
        (cNameLower.includes(lowerName) || lowerName.includes(cNameLower))
      );

      if (c._matchedByHash || isExactName || isStrongNameMatch) {
        duplicateCandidates.push({
          _id: String(c._id),
          name: c.name,
          sku: c.sku || '',
          company: c.company || c.brand || '',
          packing: c.packing || '',
          form: c.form || '',
          isActive: c.isActive !== false,
          matchReason: c._matchedByHash ? 'identical_image' : isExactName ? 'exact_name' : 'similar_name',
        });
      }

      if (c.form || c.packing || c.strength) {
        catalogVariants.push({
          label: `${c.name}${c.packing ? ` (${c.packing})` : ''}`,
          strength: cleanStringField(c.strength, ''),
          dosageForm: c.form || '',
          packSize: c.packing || '',
          verified: true,
          needsVerification: false,
          source: 'existing_catalog',
          note: `Existing catalog SKU: ${c.sku || 'N/A'}`,
          linkedProductId: String(c._id),
          linkedSku: c.sku || '',
        });
      }
    }
  } catch (err) {
    console.warn('Catalog context lookup warning:', err.message);
  }

  return {
    duplicateCandidates: duplicateCandidates.slice(0, 5),
    catalogVariants: catalogVariants.slice(0, 6),
  };
}

function buildUnverifiedFallback({
  ocrText = '',
  partialData = {},
  reason = '',
  imageHash = '',
  duplicateCandidates = [],
  groundingSources = [],
}) {
  const missingFields = [
    'productName',
    'brandName',
    'manufacturer',
    'composition',
    'strength',
    'dosageForm',
    'uses',
    'therapeuticCategory',
    'storageInstructions',
    'warnings',
  ].filter((f) => {
    const val = partialData[f];
    if (Array.isArray(val)) return val.length === 0;
    return !val || String(val).trim() === '';
  });

  return {
    success: true,
    verified: false,
    lowConfidence: true,
    verificationMessage: UNVERIFIED_PRODUCT_MESSAGE,
    failureReason: reason || 'Low recognition confidence or unreadable packaging',
    imageHash,
    extractedText: ocrText || '',
    confidenceScore: Number(partialData.confidenceScore || 0),
    overallConfidence: 'low',
    fieldConfidence: partialData.fieldConfidence || {},
    missingFields,
    uncertainFields: [
      {
        field: 'productIdentification',
        reason: reason || 'Could not confidently verify medicine identity from this image.',
      },
    ],
    duplicateCandidates,
    groundingSources,
    product: {
      name: cleanStringField(partialData.productName, ''),
      brand: cleanStringField(partialData.brandName, ''),
      manufacturer: cleanStringField(partialData.manufacturer, ''),
      company: cleanStringField(partialData.manufacturer || partialData.brandName, ''),
      composition: cleanStringField(partialData.composition, ''),
      strength: cleanStringField(partialData.strength, ''),
      category: cleanStringField(partialData.category, 'Pharma Products'),
      subCategory: cleanStringField(partialData.subCategory, ''),
      form: normalizeDosageForm(partialData.dosageForm) || '',
      packing: cleanStringField(partialData.packagingInfo, ''),
      packagingInfo: cleanStringField(partialData.packagingInfo, ''),
      mrp: partialData.mrp ? Number(partialData.mrp) || '' : '',
      batchNumber: cleanStringField(partialData.batchNumber, ''),
      expiryDate: cleanStringField(partialData.expiryDate, ''),
      hsnCode: cleanStringField(partialData.hsnCode, '30049099'),
      description: '',
      keyFeatures: [],
      uses: [],
      therapeuticCategory: '',
      variants: [],
      storageInstructions: cleanStringField(partialData.storageInstructionsVisible, ''),
      warnings: [],
      prescriptionRequired: Boolean(partialData.prescriptionRequired),
      scheduleCategory: cleanStringField(partialData.scheduleInfo, 'Unverified'),
      seoTitle: '',
      seoDescription: '',
    },
  };
}

/**
 * Full 3-stage AI medicine image recognition, OCR, grounded verification, and safety validation pipeline.
 * Supports dependency injection for `callGemini` and `getResolvedGeminiApiKey` so tests can mock cleanly.
 */
async function analyzeProductImage({
  base64,
  mime,
  currentProductId = '',
  callGemini,
  getResolvedGeminiApiKey,
}) {
  const imageHash = computeImageHash(base64);

  const { apiKey } = await getResolvedGeminiApiKey();
  if (!apiKey) {
    return {
      ...buildUnverifiedFallback({
        reason: 'GEMINI_API_KEY is not configured on the backend.',
        imageHash,
      }),
      code: 'MISSING_API_KEY',
    };
  }

  // STAGE 1: Vision AI + Verbatim OCR Packaging Extraction
  const stage1Prompt = [
    'You are an expert pharmaceutical packaging OCR and visual recognition specialist.',
    'Inspect this image carefully and extract ONLY what is genuinely visible on the packaging or product.',
    'Return ONLY strictly valid JSON matching this schema:',
    '{',
    '  "isMedicineOrPharmaProduct": true or false,',
    '  "imageQuality": "clear" | "partial" | "blurry" | "unreadable",',
    '  "ocrText": "All readable text printed on the packaging verbatim, separated by newlines",',
    '  "productName": "Exact medicine / product brand name visible (empty string if not readable)",',
    '  "brandName": "Brand or trademark name visible (empty string if unclear)",',
    '  "manufacturer": "Manufacturer / Marketed By company name visible (empty string if not visible)",',
    '  "composition": "Exact active ingredients / generic salts visible (empty string if not visible)",',
    '  "strength": "Exact strength e.g. 500 mg, 650 mg, 100 mg/5 ml (empty string if not visible)",',
    '  "dosageForm": "Tablet, Capsule, Syrup, Suspension, Injection, Cream, Ointment, Gel, Drops, Spray, Powder, Inhaler, Soap, IV Fluid, or Surgical & Device (empty string if unclear)",',
    '  "packagingInfo": "Pack size / strip / bottle volume visible e.g. 10 x 10 Tablets, 100 ml Bottle (empty string if not visible)",',
    '  "mrp": numeric MRP if printed (null if not visible),',
    '  "batchNumber": "Batch number if visible (empty string if not visible)",',
    '  "expiryDate": "YYYY-MM if printed and readable (empty string if not visible)",',
    '  "hsnCode": "HSN code if printed (empty string if not visible)",',
    '  "scheduleInfo": "e.g. Rx, Schedule H, Schedule H1, Schedule G, OTC, or empty string",',
    '  "prescriptionRequiredVisible": true or false,',
    '  "storageInstructionsVisible": "Printed storage note e.g. Store below 25°C in a dry place (empty string if not printed)",',
    '  "overallConfidence": "high" | "medium" | "low",',
    '  "confidenceScore": integer 0 to 100,',
    '  "fieldConfidence": {',
    '    "productName": "high|medium|low|missing",',
    '    "brandName": "high|medium|low|missing",',
    '    "manufacturer": "high|medium|low|missing",',
    '    "composition": "high|medium|low|missing",',
    '    "strength": "high|medium|low|missing",',
    '    "dosageForm": "high|medium|low|missing",',
    '    "packagingInfo": "high|medium|low|missing"',
    '  }',
    '}',
    'STRICT RULES:',
    '- NEVER guess or fabricate unreadable text. Leave unclear fields as empty string "" and mark confidence "missing" or "low".',
    '- If the image is NOT a medicine, healthcare, OTC, or medical device product (or is completely blank/unreadable), set isMedicineOrPharmaProduct: false and overallConfidence: "low".',
  ].join('\n');

  const stage1Res = await callGemini({
    contents: [
      {
        role: 'user',
        parts: [
          { text: stage1Prompt },
          { inlineData: { mimeType: mime, data: base64 } },
        ],
      },
    ],
    maxOutputTokens: 1200,
    temperature: 0.1,
    enableWebSearch: false,
    responseMimeType: 'application/json',
  });

  if (!stage1Res?.text) {
    const isAuthErr = stage1Res?.errorStatus === 401 || stage1Res?.errorStatus === 403;
    return {
      ...buildUnverifiedFallback({
        reason: stage1Res?.errorMessage || 'AI Vision service unavailable.',
        imageHash,
      }),
      code: isAuthErr ? 'INVALID_API_KEY' : 'VISION_FAILED',
    };
  }

  const ocrData = parseJsonObjectSafe(stage1Res.text);
  if (!ocrData) {
    return buildUnverifiedFallback({
      ocrText: stage1Res.text.slice(0, 1500),
      reason: 'Could not parse structured OCR extraction output.',
      imageHash,
    });
  }

  const ocrText = sanitizeMedicalText(ocrData.ocrText || '', 3000);
  const extractedName = cleanStringField(ocrData.productName, '');
  const extractedBrand = cleanStringField(ocrData.brandName, '');
  const extractedMfg = cleanStringField(ocrData.manufacturer, '');
  const extractedComp = cleanStringField(ocrData.composition, '');
  const extractedStrength = cleanStringField(ocrData.strength, '');
  const extractedForm = normalizeDosageForm(ocrData.dosageForm);
  const extractedPack = cleanStringField(ocrData.packagingInfo, '');
  const stage1Score = Number(ocrData.confidenceScore) || 0;

  // Lookup existing catalog for duplicate detection and verified variants
  const catalogCtx = await findCatalogContext({
    productName: extractedName,
    brandName: extractedBrand,
    composition: extractedComp,
    imageHash,
    currentProductId,
  });

  if (
    ocrData.isMedicineOrPharmaProduct === false ||
    ocrData.imageQuality === 'unreadable' ||
    (!extractedName && !extractedComp && !ocrText) ||
    stage1Score < 30
  ) {
    return buildUnverifiedFallback({
      ocrText,
      partialData: ocrData,
      reason:
        ocrData.isMedicineOrPharmaProduct === false
          ? 'The uploaded image does not appear to be a recognizable medicine or pharmaceutical product.'
          : 'Packaging text could not be read reliably from the image.',
      imageHash,
      duplicateCandidates: catalogCtx.duplicateCandidates,
    });
  }

  // STAGE 2: Verified Product Identification & Medical Reference Retrieval (with Google Search Grounding)
  const stage2Prompt = [
    'You are a clinical pharmaceutical data verification engineer for Niyansh Pharma (a licensed B2B wholesale medicine distributor in India).',
    'Based on the OCR/vision extraction below and verified medical/pharmaceutical references, generate accurate, conservative, verified product information.',
    '',
    'EXTRACTED PACKAGING DATA:',
    JSON.stringify({
      productName: extractedName,
      brandName: extractedBrand,
      manufacturer: extractedMfg,
      composition: extractedComp,
      strength: extractedStrength,
      dosageForm: extractedForm,
      packagingInfo: extractedPack,
      scheduleInfo: cleanStringField(ocrData.scheduleInfo, ''),
      storageInstructionsVisible: cleanStringField(ocrData.storageInstructionsVisible, ''),
      ocrText: ocrText.slice(0, 1200),
    }),
    '',
    'RETURN STRICTLY VALID JSON with this exact schema:',
    '{',
    '  "verified": true or false,',
    '  "overallConfidence": "high" | "medium" | "low",',
    '  "confidenceScore": integer 0 to 100,',
    '  "productName": "Verified product name",',
    '  "brandName": "Verified brand name",',
    '  "manufacturer": "Verified manufacturer / marketer name",',
    '  "composition": "Verified active ingredients & strength",',
    '  "strength": "Strength e.g. 500 mg",',
    '  "category": "One of: Pharma Products, OTC Products, Injectables, Surgical & Medical Supplies, Antibiotics & Anti-infectives, Cardiovascular & Diabetes, Gastroenterology, Respiratory Care, Ophthalmology & Dermatology, Pain Management, Ayurvedic & Herbal",',
    '  "subCategory": "Specific clinical sub-category e.g. Analgesic & Antipyretic, Proton Pump Inhibitor",',
    '  "dosageForm": "Tablet | Capsule | Syrup | Suspension | Injection | IV Fluid | Drops | Cream | Ointment | Gel | Lotion | Spray | Powder | Inhaler | Soap | Solution | Surgical & Device",',
    '  "therapeuticCategory": "Verified pharmacological / therapeutic class",',
    '  "description": "Clear, objective 2-3 sentence clinical and wholesale overview of the product. NO dosage advice, NO promotional exaggeration.",',
    '  "keyFeatures": ["3 to 5 factual formulation or packaging features"],',
    '  "uses": ["Verified medical indications / what this medicine is used for based strictly on its composition"],',
    '  "variants": [',
    '    {',
    '      "label": "e.g. 500 mg Tablet (10 x 10)",',
    '      "strength": "500 mg",',
    '      "dosageForm": "Tablet",',
    '      "packSize": "10 x 10 Tablets",',
    '      "verified": true or false,',
    '      "needsVerification": true or false,',
    '      "source": "packaging | verified_reference | uncertain",',
    '      "note": "Brief factual note if needs verification"',
    '    }',
    '  ],',
    '  "packagingInfo": "Standard packaging specification",',
    '  "storageInstructions": "Verified storage instructions (e.g., Store in a cool, dry place below 25°C, protect from light and moisture)",',
    '  "warnings": ["Important precautions and safety warnings (e.g., pregnancy/hepatic/renal/allergy warnings, keep out of reach of children)"],',
    '  "prescriptionRequired": true or false,',
    '  "scheduleCategory": "Schedule H | Schedule H1 | Schedule X | Schedule G | OTC | Unverified",',
    '  "seoTitle": "Concise SEO title <= 65 chars (e.g. Dolo 650 Tablet (Paracetamol 650mg) | Niyansh Pharma)",',
    '  "seoDescription": "Concise factual SEO meta description <= 155 chars without dosage advice",',
    '  "fieldConfidence": {',
    '    "productName": "high|medium|low|uncertain|missing",',
    '    "brandName": "high|medium|low|uncertain|missing",',
    '    "manufacturer": "high|medium|low|uncertain|missing",',
    '    "composition": "high|medium|low|uncertain|missing",',
    '    "strength": "high|medium|low|uncertain|missing",',
    '    "category": "high|medium|low|uncertain|missing",',
    '    "subCategory": "high|medium|low|uncertain|missing",',
    '    "dosageForm": "high|medium|low|uncertain|missing",',
    '    "uses": "high|medium|low|uncertain|missing",',
    '    "therapeuticCategory": "high|medium|low|uncertain|missing",',
    '    "variants": "high|medium|low|uncertain|missing",',
    '    "storageInstructions": "high|medium|low|uncertain|missing",',
    '    "warnings": "high|medium|low|uncertain|missing"',
    '  },',
    '  "verifiedFacts": ["Short list of facts directly confirmed by packaging or verified medical references"],',
    '  "uncertainFields": [{"field": "fieldName", "reason": "Why admin should double-check this field"}]',
    '}',
    '',
    'CRITICAL MEDICAL & VARIANT SAFETY RULES:',
    '1. NEVER invent variants or assume a medicine is available in every strength or form. ONLY include variants supported by verified reference data or directly shown on the packaging. If a variant is uncertain, mark verified: false and needsVerification: true.',
    '2. NEVER generate unsupported medical claims.',
    '3. NEVER recommend dosages, frequencies, or self-medication instructions (no "take 1 tablet twice daily").',
    '4. Flag prescription-only products accurately (prescriptionRequired: true for Schedule H / H1 / X / Rx-only formulations).',
    '5. Clearly distinguish verified facts from uncertain fields. If the medicine identity or composition cannot be reliably verified, set "verified": false and "overallConfidence": "low".',
  ].join('\n');

  const stage2Res = await callGemini({
    contents: [
      {
        role: 'user',
        parts: [{ text: stage2Prompt }],
      },
    ],
    maxOutputTokens: 2200,
    temperature: 0.15,
    enableWebSearch: true,
    responseMimeType: 'application/json',
  });

  // Extract grounding sources if Gemini included web search citations
  const groundingSources = [];
  if (stage2Res?.text && stage2Res.text.includes('**Sources:**')) {
    const sourceLines = stage2Res.text.split('**Sources:**')[1] || '';
    for (const line of sourceLines.split('\n')) {
      const m = line.match(/•\s*(.+?):\s*(https?:\/\/\S+)/);
      if (m) {
        groundingSources.push({ title: m[1].trim(), url: m[2].trim() });
      }
    }
  }

  const stage2RawJsonText = stage2Res?.text ? stage2Res.text.split('**Sources:**')[0].trim() : '';
  const enriched = parseJsonObjectSafe(stage2RawJsonText);

  if (!enriched) {
    // Graceful partial result: keep OCR extracted details but mark unverified so admin can review/enter manually
    return buildUnverifiedFallback({
      ocrText,
      partialData: ocrData,
      reason: 'Could not verify medical reference data for this packaging.',
      imageHash,
      duplicateCandidates: catalogCtx.duplicateCandidates,
      groundingSources,
    });
  }

  // STAGE 3: Backend Schema & Medical Safety Validation
  const finalName = cleanStringField(enriched.productName, extractedName);
  const finalBrand = cleanStringField(enriched.brandName, extractedBrand || finalName);
  const finalMfg = cleanStringField(enriched.manufacturer, extractedMfg);
  const finalComp = cleanStringField(enriched.composition, extractedComp);
  const finalStrength = cleanStringField(enriched.strength, extractedStrength);
  const finalForm = normalizeDosageForm(enriched.dosageForm || extractedForm);
  const finalPack = cleanStringField(enriched.packagingInfo, extractedPack);
  const finalCategory = cleanStringField(enriched.category, 'Pharma Products');
  const finalSubCategory = cleanStringField(enriched.subCategory, '');
  const finalTherapeutic = sanitizeMedicalText(enriched.therapeuticCategory || '', 160);
  const finalDesc = sanitizeMedicalText(enriched.description || '', 1200);
  const finalStorage = sanitizeMedicalText(
    enriched.storageInstructions || ocrData.storageInstructionsVisible || '',
    300
  );
  const finalUses = sanitizeStringArray(enriched.uses, 8, 220);
  const finalFeatures = sanitizeStringArray(enriched.keyFeatures, 6, 180);
  const finalWarnings = sanitizeStringArray(enriched.warnings, 8, 240);
  const finalVariants = normalizeVariantsList(enriched.variants, catalogCtx.catalogVariants);

  const prescriptionRequired =
    enriched.prescriptionRequired === true ||
    ocrData.prescriptionRequiredVisible === true ||
    /\b(rx|schedule\s*h|schedule\s*h1|schedule\s*x)\b/i.test(
      `${enriched.scheduleCategory || ''} ${ocrData.scheduleInfo || ''}`
    );

  const scheduleCategory = cleanStringField(
    enriched.scheduleCategory || ocrData.scheduleInfo,
    prescriptionRequired ? 'Schedule H (Rx)' : 'Unverified'
  );

  const rawScore = Number(enriched.confidenceScore);
  const confidenceScore = Number.isFinite(rawScore)
    ? Math.max(0, Math.min(100, Math.round(rawScore)))
    : Math.max(0, Math.min(100, stage1Score));

  const fieldConfidence = {
    productName: normalizeConfidenceLevel(enriched.fieldConfidence?.productName || ocrData.fieldConfidence?.productName, finalName ? 'medium' : 'missing'),
    brandName: normalizeConfidenceLevel(enriched.fieldConfidence?.brandName || ocrData.fieldConfidence?.brandName, finalBrand ? 'medium' : 'missing'),
    manufacturer: normalizeConfidenceLevel(enriched.fieldConfidence?.manufacturer || ocrData.fieldConfidence?.manufacturer, finalMfg ? 'medium' : 'missing'),
    composition: normalizeConfidenceLevel(enriched.fieldConfidence?.composition || ocrData.fieldConfidence?.composition, finalComp ? 'medium' : 'missing'),
    strength: normalizeConfidenceLevel(enriched.fieldConfidence?.strength || ocrData.fieldConfidence?.strength, finalStrength ? 'medium' : 'missing'),
    category: normalizeConfidenceLevel(enriched.fieldConfidence?.category, finalCategory ? 'medium' : 'missing'),
    subCategory: normalizeConfidenceLevel(enriched.fieldConfidence?.subCategory, finalSubCategory ? 'medium' : 'missing'),
    dosageForm: normalizeConfidenceLevel(enriched.fieldConfidence?.dosageForm || ocrData.fieldConfidence?.dosageForm, finalForm ? 'medium' : 'missing'),
    uses: normalizeConfidenceLevel(enriched.fieldConfidence?.uses, finalUses.length ? 'medium' : 'missing'),
    therapeuticCategory: normalizeConfidenceLevel(enriched.fieldConfidence?.therapeuticCategory, finalTherapeutic ? 'medium' : 'missing'),
    variants: normalizeConfidenceLevel(enriched.fieldConfidence?.variants, finalVariants.length ? 'medium' : 'uncertain'),
    storageInstructions: normalizeConfidenceLevel(enriched.fieldConfidence?.storageInstructions, finalStorage ? 'medium' : 'missing'),
    warnings: normalizeConfidenceLevel(enriched.fieldConfidence?.warnings, finalWarnings.length ? 'medium' : 'missing'),
  };

  const productSnapshot = {
    name: finalName,
    brand: finalBrand,
    manufacturer: finalMfg,
    company: finalMfg || finalBrand,
    composition: finalComp,
    strength: finalStrength,
    category: finalCategory,
    subCategory: finalSubCategory,
    form: finalForm,
    packing: finalPack,
    packagingInfo: finalPack,
    mrp: ocrData.mrp !== null && ocrData.mrp !== undefined && !isNaN(Number(ocrData.mrp)) ? Number(ocrData.mrp) : '',
    batchNumber: cleanStringField(ocrData.batchNumber, ''),
    expiryDate: /^\d{4}-\d{2}$/.test(cleanStringField(ocrData.expiryDate, '')) ? cleanStringField(ocrData.expiryDate, '') : '',
    hsnCode: cleanStringField(ocrData.hsnCode, '30049099'),
    description: finalDesc,
    keyFeatures: finalFeatures,
    uses: finalUses,
    therapeuticCategory: finalTherapeutic,
    variants: finalVariants,
    storageInstructions: finalStorage,
    warnings: finalWarnings,
    prescriptionRequired,
    scheduleCategory,
    seoTitle: sanitizeMedicalText(
      enriched.seoTitle || (finalName ? `${finalName} | Niyansh Pharma` : ''),
      70
    ),
    seoDescription: sanitizeMedicalText(
      enriched.seoDescription ||
        (finalName && finalComp ? `${finalName} (${finalComp}) wholesale details at Niyansh Pharma.` : ''),
      160
    ),
  };

  const missingFields = [];
  if (!productSnapshot.name) missingFields.push('productName');
  if (!productSnapshot.brand) missingFields.push('brandName');
  if (!productSnapshot.manufacturer) missingFields.push('manufacturer');
  if (!productSnapshot.composition) missingFields.push('composition');
  if (!productSnapshot.strength) missingFields.push('strength');
  if (!productSnapshot.form) missingFields.push('dosageForm');
  if (!productSnapshot.packing) missingFields.push('packagingInfo');
  if (!productSnapshot.therapeuticCategory) missingFields.push('therapeuticCategory');
  if (productSnapshot.uses.length === 0) missingFields.push('uses');
  if (productSnapshot.warnings.length === 0) missingFields.push('warnings');
  if (!productSnapshot.storageInstructions) missingFields.push('storageInstructions');

  const uncertainFields = Array.isArray(enriched.uncertainFields)
    ? enriched.uncertainFields
        .filter((u) => u && u.field)
        .slice(0, 12)
        .map((u) => ({
          field: String(u.field).trim(),
          reason: sanitizeMedicalText(u.reason || 'Please verify manually.', 200),
        }))
    : [];

  for (const [k, conf] of Object.entries(fieldConfidence)) {
    if ((conf === 'low' || conf === 'uncertain') && !uncertainFields.some((u) => u.field === k)) {
      uncertainFields.push({ field: k, reason: 'Low extraction confidence; please verify against packaging.' });
    }
  }

  const isLowConfidence =
    enriched.verified === false ||
    normalizeConfidenceLevel(enriched.overallConfidence, 'low') === 'low' ||
    confidenceScore < 45 ||
    (!productSnapshot.name && !productSnapshot.composition);

  const overallConfidence = isLowConfidence
    ? 'low'
    : confidenceScore >= 78
    ? 'high'
    : 'medium';

  return {
    success: true,
    verified: !isLowConfidence,
    lowConfidence: isLowConfidence,
    verificationMessage: isLowConfidence
      ? UNVERIFIED_PRODUCT_MESSAGE
      : 'AI extraction complete. Please review, edit if needed, and approve before publishing.',
    imageHash,
    extractedText: ocrText,
    confidenceScore,
    overallConfidence,
    fieldConfidence,
    missingFields,
    uncertainFields,
    verifiedFacts: sanitizeStringArray(enriched.verifiedFacts, 8, 220),
    duplicateCandidates: catalogCtx.duplicateCandidates,
    groundingSources: groundingSources.slice(0, 4),
    modelUsed: stage2Res.modelUsed || stage1Res.modelUsed || 'gemini-vision',
    product: productSnapshot,
  };
}

module.exports = {
  UNVERIFIED_PRODUCT_MESSAGE,
  analyzeProductImage,
  sanitizeMedicalText,
  normalizeVariantsList,
  computeImageHash,
  findCatalogContext,
};
