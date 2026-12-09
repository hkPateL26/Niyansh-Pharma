process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_key_for_ai_tests';

const assert = require('assert');
const http = require('http');
const crypto = require('crypto');
const express = require('express');
const jwt = require('jsonwebtoken');

// Clean in-memory stores backing Mongoose-like model stubs
const stores = {
  products: [],
  companies: [],
  users: [],
  siteSettings: [],
  customFieldDefs: [],
  auditLogs: [],
};

function genId() {
  return crypto.randomBytes(12).toString('hex');
}

function matchesFilter(doc, query = {}) {
  if (!query || typeof query !== 'object') return true;
  for (const [key, val] of Object.entries(query)) {
    if (key === '$or' && Array.isArray(val)) {
      if (!val.some((sub) => matchesFilter(doc, sub))) return false;
      continue;
    }
    if (key === '$and' && Array.isArray(val)) {
      if (!val.every((sub) => matchesFilter(doc, sub))) return false;
      continue;
    }
    const docVal = doc[key];
    if (val === null) {
      if (docVal !== null && docVal !== undefined) return false;
    } else if (val instanceof RegExp) {
      if (!val.test(String(docVal || ''))) return false;
    } else if (typeof val === 'object' && !Array.isArray(val)) {
      if (val.$ne !== undefined && docVal === val.$ne) return false;
      if (val.$in !== undefined && !val.$in.includes(docVal)) return false;
      if (val.$lte !== undefined && !(Number(docVal) <= Number(val.$lte))) return false;
      if (val.$gte !== undefined && !(Number(docVal) >= Number(val.$gte))) return false;
      if (val.$regex !== undefined) {
        const rx =
          val.$regex instanceof RegExp
            ? val.$regex
            : new RegExp(val.$regex, val.$options || '');
        const target = Array.isArray(docVal) ? docVal.join(' ') : String(docVal || '');
        if (!rx.test(target)) return false;
      }
    } else {
      if (docVal !== val) return false;
    }
  }
  return true;
}

function createChain(executor) {
  const state = { sort: null, limit: null, skip: null, select: null };
  const chain = {
    sort(s) { state.sort = s; return chain; },
    limit(n) { state.limit = Number(n); return chain; },
    skip(n) { state.skip = Number(n); return chain; },
    select(s) { state.select = s; return chain; },
    lean() { return chain; },
    populate() { return chain; },
    then(resolve, reject) { return executor(state).then(resolve, reject); },
    catch(reject) { return executor(state).catch(reject); },
  };
  return chain;
}

function createStubModel(storeName) {
  function attachSave(doc) {
    Object.defineProperty(doc, 'save', {
      enumerable: false,
      configurable: true,
      value: async function () {
        const list = stores[storeName];
        const idx = list.findIndex((item) => item._id === this._id);
        this.updatedAt = new Date().toISOString();
        if (idx >= 0) {
          list[idx] = { ...this };
        } else {
          list.push({ ...this });
        }
        return attachSave({ ...this });
      },
    });
    return doc;
  }

  const Model = function (data = {}) {
    const now = new Date().toISOString();
    return attachSave({
      _id: data._id || genId(),
      createdAt: now,
      updatedAt: now,
      ...data,
    });
  };

  Model.find = (query = {}) =>
    createChain(async ({ limit, skip }) => {
      let res = stores[storeName].filter((d) => matchesFilter(d, query)).map((d) => ({ ...d }));
      if (skip) res = res.slice(skip);
      if (limit) res = res.slice(0, limit);
      return res.map(attachSave);
    });

  Model.findOne = (query = {}) =>
    createChain(async () => {
      const found = stores[storeName].find((d) => matchesFilter(d, query));
      return found ? attachSave({ ...found }) : null;
    });

  Model.findById = (id) => Model.findOne({ _id: String(id) });

  Model.create = async (data) => {
    const doc = new Model(data);
    return doc.save();
  };

  Model.countDocuments = async (query = {}) =>
    stores[storeName].filter((d) => matchesFilter(d, query)).length;

  Model.distinct = async (field) => [
    ...new Set(stores[storeName].map((d) => d[field]).filter(Boolean)),
  ];

  Model.findOneAndUpdate = async (query, update = {}, opts = {}) => {
    const existing = await Model.findOne(query);
    if (!existing) {
      if (opts.upsert) {
        return Model.create({ ...query, ...(update.$set || update) });
      }
      return null;
    }
    Object.assign(existing, update.$set || update);
    return existing.save();
  };

  Model.updateMany = async () => ({ modifiedCount: 0 });
  Model.deleteOne = async (query) => {
    const idx = stores[storeName].findIndex((d) => matchesFilter(d, query));
    if (idx >= 0) {
      stores[storeName].splice(idx, 1);
      return { deletedCount: 1 };
    }
    return { deletedCount: 0 };
  };

  return Model;
}

// Install stubs into require.cache BEFORE loading routes/utils
const path = require('path');
const stubMap = {
  [path.resolve(__dirname, '../models/Product.js')]: createStubModel('products'),
  [path.resolve(__dirname, '../models/Company.js')]: createStubModel('companies'),
  [path.resolve(__dirname, '../models/User.js')]: createStubModel('users'),
  [path.resolve(__dirname, '../models/SiteSetting.js')]: createStubModel('siteSettings'),
  [path.resolve(__dirname, '../models/CustomFieldDef.js')]: createStubModel('customFieldDefs'),
  [path.resolve(__dirname, '../models/AuditLog.js')]: createStubModel('auditLogs'),
  [path.resolve(__dirname, '../models/ChatSession.js')]: createStubModel('auditLogs'),
  [path.resolve(__dirname, '../models/AiQueryLog.js')]: createStubModel('auditLogs'),
  [path.resolve(__dirname, '../models/NewsUpdate.js')]: createStubModel('auditLogs'),
};

for (const [modPath, stub] of Object.entries(stubMap)) {
  require.cache[modPath] = {
    id: modPath,
    filename: modPath,
    loaded: true,
    exports: stub,
  };
}

const {
  analyzeProductImage,
  sanitizeMedicalText,
  normalizeVariantsList,
  UNVERIFIED_PRODUCT_MESSAGE,
} = require('../utils/aiProductAnalyzer');
const productRoutes = require('../routes/productRoutes');
const aiRoutes = require('../routes/aiRoutes');

function makeReq(server, { path: reqPath, method = 'GET', headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const addr = server.address();
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: addr.port,
        path: reqPath,
        method,
        headers: { 'Content-Type': 'application/json', ...headers },
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          let data = raw;
          try { data = JSON.parse(raw); } catch (_) {}
          resolve({ status: res.statusCode, data });
        });
      }
    );
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function run() {
  let passed = 0;
  const check = (cond, label) => {
    assert(cond, `FAILED: ${label}`);
    console.log(`  PASS: ${label}`);
    passed++;
  };

  console.log('--- 1. Unit Tests: Medical Safety & Variant Normalization ---');
  const sanitized = sanitizeMedicalText(
    'Used for fever and mild pain. Take 1 tablet twice daily. Recommended dose: 500 mg daily. Consult doctor.'
  );
  check(!/take 1 tablet/i.test(sanitized), 'Strips explicit dosage instruction phrases');
  check(!/recommended dose/i.test(sanitized), 'Strips recommended dose phrases');
  check(sanitized.includes('Used for fever and mild pain'), 'Preserves safe medical use text');

  const normalizedVars = normalizeVariantsList([
    { strength: '500 mg', dosageForm: 'tablet', packSize: '10 x 10', verified: true },
    { strength: '500 mg', dosageForm: 'Tablet', packSize: '10 x 10', verified: true },
    { strength: '650 mg', dosageForm: 'Tablet', packSize: '15 Tablets', verified: false },
  ]);
  check(normalizedVars.length === 2, 'Deduplicates identical variants');
  check(normalizedVars[0].dosageForm === 'Tablet', 'Normalizes dosage form');
  check(normalizedVars[1].needsVerification === true && normalizedVars[1].verified === false, 'Marks unverified variants for admin verification');

  console.log('\n--- 2. Analyzer Pipeline: High-Confidence Medicine Extraction ---');
  const sampleBase64 = Buffer.from('fake-medicine-strip-image-bytes').toString('base64');
  let stageCallCount = 0;
  const mockGeminiSuccess = async () => {
    stageCallCount++;
    if (stageCallCount === 1) {
      return {
        modelUsed: 'gemini-3.5-flash',
        text: JSON.stringify({
          isMedicineOrPharmaProduct: true,
          imageQuality: 'clear',
          ocrText: 'DOLO-650\nParacetamol Tablets IP 650 mg\nMicro Labs Ltd\n15 Tablets\nSchedule G',
          productName: 'Dolo-650',
          brandName: 'Dolo',
          manufacturer: 'Micro Labs Ltd',
          composition: 'Paracetamol IP 650 mg',
          strength: '650 mg',
          dosageForm: 'Tablet',
          packagingInfo: '15 Tablets Strip',
          mrp: 33.76,
          batchNumber: 'DL2408',
          expiryDate: '2028-08',
          hsnCode: '3004',
          scheduleInfo: 'OTC / Schedule G',
          prescriptionRequiredVisible: false,
          storageInstructionsVisible: 'Store below 30°C in a dry place',
          overallConfidence: 'high',
          confidenceScore: 93,
          fieldConfidence: {
            productName: 'high',
            brandName: 'high',
            manufacturer: 'high',
            composition: 'high',
            strength: 'high',
            dosageForm: 'high',
            packagingInfo: 'high',
          },
        }),
      };
    }
    return {
      modelUsed: 'gemini-3.5-flash',
      text: `${JSON.stringify({
        verified: true,
        overallConfidence: 'high',
        confidenceScore: 92,
        productName: 'Dolo 650 Tablet',
        brandName: 'Dolo',
        manufacturer: 'Micro Labs Ltd',
        composition: 'Paracetamol / Acetaminophen (650 mg)',
        strength: '650 mg',
        category: 'Pharma Products',
        subCategory: 'Analgesic & Antipyretic',
        dosageForm: 'Tablet',
        therapeuticCategory: 'Analgesic and Antipyretic',
        description: 'Dolo 650 Tablet contains Paracetamol 650 mg, an analgesic and antipyretic formulation manufactured by Micro Labs Ltd.',
        keyFeatures: ['650 mg Paracetamol IP formulation', '15-tablet blister strip', 'WHO-GMP compliant manufacturing'],
        uses: ['Temporary relief of fever', 'Relief of mild to moderate headache, body ache, and dental pain'],
        variants: [
          { label: '500 mg Tablet (15 Tablets)', strength: '500 mg', dosageForm: 'Tablet', packSize: '15 Tablets', verified: true, needsVerification: false, source: 'verified_reference' },
          { label: '650 mg Tablet (15 Tablets)', strength: '650 mg', dosageForm: 'Tablet', packSize: '15 Tablets', verified: true, needsVerification: false, source: 'packaging' },
        ],
        packagingInfo: '15 Tablets Blister Strip',
        storageInstructions: 'Store below 30°C in a cool, dry place protected from moisture.',
        warnings: ['Do not exceed advised frequency due to risk of hepatotoxicity', 'Avoid alcohol consumption while using paracetamol products'],
        prescriptionRequired: false,
        scheduleCategory: 'OTC',
        seoTitle: 'Dolo 650 Tablet (Paracetamol 650mg) | Niyansh Pharma',
        seoDescription: 'Wholesale info for Dolo 650 Tablet containing Paracetamol 650 mg by Micro Labs Ltd at Niyansh Pharma.',
        fieldConfidence: {
          productName: 'high',
          brandName: 'high',
          manufacturer: 'high',
          composition: 'high',
          strength: 'high',
          uses: 'high',
          therapeuticCategory: 'high',
          variants: 'high',
          storageInstructions: 'high',
          warnings: 'high',
        },
        verifiedFacts: ['Contains Paracetamol IP 650 mg'],
        uncertainFields: [],
      })}\n\n**Sources:**\n• CDSCO Reference: https://cdsco.gov.in`,
    };
  };

  const successRes = await analyzeProductImage({
    base64: sampleBase64,
    mime: 'image/jpeg',
    callGemini: mockGeminiSuccess,
    getResolvedGeminiApiKey: async () => ({ apiKey: 'fake-key-1234567890' }),
  });

  check(successRes.verified === true && successRes.lowConfidence === false, 'High-confidence extraction verified');
  check(successRes.product.name === 'Dolo 650 Tablet', 'Extracted product name');
  check(successRes.product.uses.length === 2, 'Extracted verified medical uses');
  check(successRes.product.variants.length === 2, 'Extracted verified variants');
  check(successRes.groundingSources.length === 1, 'Captured grounding source URL');
  check(Boolean(successRes.imageHash), 'Computed image hash for duplicate protection');

  console.log('\n--- 3. Analyzer Pipeline: Unreadable / Low-Confidence & Missing Key ---');
  const blurryRes = await analyzeProductImage({
    base64: sampleBase64,
    mime: 'image/jpeg',
    callGemini: async () => ({
      text: JSON.stringify({
        isMedicineOrPharmaProduct: false,
        imageQuality: 'blurry',
        ocrText: '',
        overallConfidence: 'low',
        confidenceScore: 15,
      }),
    }),
    getResolvedGeminiApiKey: async () => ({ apiKey: 'fake-key-1234567890' }),
  });
  check(blurryRes.verified === false && blurryRes.lowConfidence === true, 'Flags blurry/non-medicine image as unverified');
  check(blurryRes.verificationMessage === UNVERIFIED_PRODUCT_MESSAGE, 'Returns exact required unverified message');

  const noKeyRes = await analyzeProductImage({
    base64: sampleBase64,
    mime: 'image/jpeg',
    callGemini: async () => ({ text: null }),
    getResolvedGeminiApiKey: async () => ({ apiKey: '' }),
  });
  check(noKeyRes.code === 'MISSING_API_KEY' && noKeyRes.verificationMessage === UNVERIFIED_PRODUCT_MESSAGE, 'Handles missing Gemini API key safely');

  console.log('\n--- 4. HTTP Route Integration: Auth, Validation, Approval Gate & Public Display ---');
  const adminUser = await stubMap[path.resolve(__dirname, '../models/User.js')].create({
    name: 'Admin Tester',
    email: 'admin@niyanshpharma.com',
    role: 'admin',
    isActive: true,
    permissions: { canManageProducts: true, canDeleteProducts: true },
  });
  const limitedAdmin = await stubMap[path.resolve(__dirname, '../models/User.js')].create({
    name: 'Limited Admin',
    email: 'limited@niyanshpharma.com',
    role: 'admin',
    isActive: true,
    permissions: { canManageProducts: false },
  });
  const chemistUser = await stubMap[path.resolve(__dirname, '../models/User.js')].create({
    name: 'Chemist',
    email: 'chemist@example.com',
    role: 'user',
    isActive: true,
  });

  const adminToken = jwt.sign({ id: adminUser._id }, process.env.JWT_SECRET);
  const limitedToken = jwt.sign({ id: limitedAdmin._id }, process.env.JWT_SECRET);
  const chemistToken = jwt.sign({ id: chemistUser._id }, process.env.JWT_SECRET);

  const app = express();
  app.use(express.json({ limit: '10mb' }));
  app.use('/api/products', productRoutes);
  app.use('/api/ai', aiRoutes);

  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));

  try {
    // Auth checks on AI analyze endpoint
    const unauthAi = await makeReq(server, {
      path: '/api/ai/analyze-product-image',
      method: 'POST',
      body: { imageBase64: sampleBase64, imageMimeType: 'image/jpeg' },
    });
    check(unauthAi.status === 401, 'Rejects unauthenticated AI image analysis (401)');

    const chemistAi = await makeReq(server, {
      path: '/api/ai/analyze-product-image',
      method: 'POST',
      headers: { Authorization: `Bearer ${chemistToken}` },
      body: { imageBase64: sampleBase64, imageMimeType: 'image/jpeg' },
    });
    check(chemistAi.status === 403, 'Rejects non-admin AI image analysis (403)');

    const limitedAi = await makeReq(server, {
      path: '/api/ai/analyze-product-image',
      method: 'POST',
      headers: { Authorization: `Bearer ${limitedToken}` },
      body: { imageBase64: sampleBase64, imageMimeType: 'image/jpeg' },
    });
    check(limitedAi.status === 403, 'Enforces canManageProducts permission on AI image analysis (403)');

    const badMime = await makeReq(server, {
      path: '/api/ai/analyze-product-image',
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: { imageBase64: sampleBase64, imageMimeType: 'application/pdf' },
    });
    check(badMime.status === 400, 'Rejects invalid image format (400)');

    const emptyImg = await makeReq(server, {
      path: '/api/ai/analyze-product-image',
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {},
    });
    check(emptyImg.status === 400, 'Rejects empty image payload (400)');

    // Approval Gate Test 1: Creating AI product with pending_review MUST force isActive = false
    const pendingCreate = await makeReq(server, {
      path: '/api/products',
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {
        name: 'AZITHRAL 500',
        brand: 'ALEMBIC',
        company: 'ALEMBIC PHARMACEUTICALS',
        sku: 'SKU-AI-001',
        price: 92,
        mrp: 132,
        stockQuantity: 50,
        isActive: true, // Attempt to auto-publish without approval!
        strength: '500 mg',
        therapeuticCategory: 'Macrolide Antibiotic',
        uses: ['Bacterial respiratory tract infections'],
        warnings: ['Prescription medicine. Consult a doctor.'],
        prescriptionRequired: true,
        scheduleCategory: 'Schedule H',
        imageHashes: [successRes.imageHash],
        aiVerification: {
          hasAiContent: true,
          approvalStatus: 'pending_review',
          confidence: 'high',
          confidenceScore: 91,
        },
      },
    });
    check(pendingCreate.status === 201, 'Saves pending-review AI product as draft (201)');
    check(pendingCreate.data.product.isActive === false, 'Backend blocks auto-publish (forces isActive: false)');
    check(pendingCreate.data.product.verificationStatus === 'pending_review', 'Sets verificationStatus: pending_review');

    const pendingId = pendingCreate.data.product._id;

    // Public GET must NOT expose pending_review product!
    const publicPendingGet = await makeReq(server, { path: `/api/products/${pendingId}` });
    check(publicPendingGet.status === 404, 'Public GET /api/products/:id hides unapproved pending_review product (404)');

    // Quick-toggle isActive=true without approving AI content must fail with 400
    const quickPublishFail = await makeReq(server, {
      path: `/api/products/${pendingId}`,
      method: 'PUT',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: { isActive: true },
    });
    check(quickPublishFail.status === 400, 'Blocks quick-toggle publish while AI content is pending_review (400)');

    // Duplicate detection on identical imageHash & name
    const dupCheck = await analyzeProductImage({
      base64: sampleBase64,
      mime: 'image/jpeg',
      callGemini: async () => {
        stageCallCount = 0;
        return mockGeminiSuccess();
      },
      getResolvedGeminiApiKey: async () => ({ apiKey: 'fake-key-1234567890' }),
    });
    check(
      dupCheck.duplicateCandidates.some((d) => d._id === pendingId && d.matchReason === 'identical_image'),
      'Detects duplicate upload by imageHash'
    );

    // Approve AI content & publish
    const approveUpdate = await makeReq(server, {
      path: `/api/products/${pendingId}`,
      method: 'PUT',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {
        isActive: true,
        aiVerification: {
          hasAiContent: true,
          approvalStatus: 'approved',
          confidence: 'high',
          confidenceScore: 91,
        },
      },
    });
    check(approveUpdate.status === 200, 'Approving AI content succeeds (200)');
    check(approveUpdate.data.product.isActive === true, 'Approved product is now live (isActive: true)');
    check(approveUpdate.data.product.verificationStatus === 'approved', 'verificationStatus updated to approved');
    check(Boolean(approveUpdate.data.product.aiVerification?.approvedBy), 'Records approving admin identity');

    // Public GET now returns approved product + AI fields
    const publicApprovedGet = await makeReq(server, { path: `/api/products/${pendingId}` });
    check(publicApprovedGet.status === 200, 'Public GET returns approved product (200)');
    check(publicApprovedGet.data.product.strength === '500 mg', 'Persists & returns strength');
    check(publicApprovedGet.data.product.prescriptionRequired === true, 'Persists & returns Rx flag');

    // Search by therapeuticCategory or strength works
    const searchByStrength = await makeReq(server, { path: '/api/products?search=Macrolide' });
    check(searchByStrength.status === 200 && searchByStrength.data.products.length === 1, 'Search finds product by therapeuticCategory');

    // Reject AI content clears AI medical/SEO/variant arrays
    const rejectUpdate = await makeReq(server, {
      path: `/api/products/${pendingId}`,
      method: 'PUT',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {
        isActive: true,
        aiVerification: {
          hasAiContent: true,
          approvalStatus: 'rejected',
        },
      },
    });
    check(rejectUpdate.status === 200, 'Rejecting AI content succeeds (200)');
    check(rejectUpdate.data.product.verificationStatus === 'manual', 'Rejected AI switches verificationStatus to manual');
    check(Array.isArray(rejectUpdate.data.product.uses) && rejectUpdate.data.product.uses.length === 0, 'Rejecting AI clears unapproved medical uses');

    // Existing manual product creation still works untouched
    const manualCreate = await makeReq(server, {
      path: '/api/products',
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {
        name: 'LEGACY PARACETAMOL 500',
        company: 'DAXIA',
        sku: 'SKU-LEG-001',
        price: 18,
        mrp: 28,
        stockQuantity: 100,
      },
    });
    check(manualCreate.status === 201 && manualCreate.data.product.isActive === true, 'Legacy manual product creation works unchanged');

    console.log(`\nALL ${passed} TESTS PASSED.`);
  } finally {
    server.close();
  }
}

run().catch((err) => {
  console.error('TEST FAILURE:', err);
  process.exit(1);
});
