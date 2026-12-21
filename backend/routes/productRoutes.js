const express = require('express');
const router = express.Router();
const isValidObjectId = (id) => typeof id === 'string' && /^[a-fA-F0-9]{24}$/.test(id);
const path = require('path');
const fs = require('fs');
const https = require('https');
const multer = require('multer');
const Product = require('../models/Product');
const Company = require('../models/Company');
const User = require('../models/User');
const CustomFieldDef = require('../models/CustomFieldDef');
const jwt = require('jsonwebtoken');
const cloudinary = require('../config/cloudinary');
const { protect, optionalProtect, adminOnly, superAdminOnly, checkPermission } = require('../middleware/authMiddleware');
const { logAuditEvent } = require('../utils/auditLogger');
const { sanitizeProduct, cleanStringField, isNiyanshManufacturer } = require('../utils/productSanitizer');
const { applyPtrVisibilityToProduct } = require('../utils/ptrVisibility');
const { sanitizeMedicalText, normalizeVariantsList } = require('../utils/aiProductAnalyzer');
const { invalidateSitemapCache } = require('./seoRoutes');
const { ensureUniqueSlug, generateSlug } = require('../utils/slugUtils');
const { notifyIndexNow } = require('../utils/indexNow');

function sanitizeValidatedAiProductFields(body = {}, reqUser = null, existingProduct = null) {
  const incomingAi = body.aiVerification && typeof body.aiVerification === 'object' ? body.aiVerification : null;
  const effectiveAi = incomingAi || existingProduct?.aiVerification || null;
  const hasAiContent = Boolean(effectiveAi?.hasAiContent);
  const approvalStatus = effectiveAi?.approvalStatus || (hasAiContent ? 'pending_review' : 'none');

  const cleanList = (arr, maxItems = 10, maxLen = 240) =>
    Array.isArray(arr)
      ? arr.map((s) => sanitizeMedicalText(String(s || ''), maxLen)).filter((s) => s.length >= 2).slice(0, maxItems)
      : undefined;

  const isRejected = hasAiContent && approvalStatus === 'rejected';
  const isApproved = hasAiContent && approvalStatus === 'approved';
  const isPendingReview = hasAiContent && !isApproved && !isRejected;

  const patch = {};
  if (body.strength !== undefined) patch.strength = cleanStringField(body.strength, '').slice(0, 100);
  if (body.packagingInfo !== undefined) patch.packagingInfo = cleanStringField(body.packagingInfo, '').slice(0, 200);
  if (body.prescriptionRequired !== undefined) patch.prescriptionRequired = Boolean(body.prescriptionRequired);
  if (body.scheduleCategory !== undefined) patch.scheduleCategory = cleanStringField(body.scheduleCategory, '').slice(0, 64);
  if (body.extractedOcrText !== undefined) patch.extractedOcrText = typeof body.extractedOcrText === 'string' ? body.extractedOcrText.slice(0, 4000) : '';
  if (Array.isArray(body.imageHashes)) {
    patch.imageHashes = [...new Set(body.imageHashes.map((h) => String(h || '').trim()).filter(Boolean))].slice(0, 10);
  }

  if (isRejected) {
    patch.therapeuticCategory = '';
    patch.uses = [];
    patch.keyFeatures = [];
    patch.variants = [];
    patch.storageInstructions = '';
    patch.warnings = [];
    patch.seoTitle = '';
    patch.seoDescription = '';
    patch.verificationStatus = 'manual';
  } else {
    if (body.therapeuticCategory !== undefined) patch.therapeuticCategory = sanitizeMedicalText(body.therapeuticCategory, 160);
    if (body.uses !== undefined) patch.uses = cleanList(body.uses, 10, 240) || [];
    if (body.keyFeatures !== undefined) patch.keyFeatures = cleanList(body.keyFeatures, 8, 200) || [];
    if (body.variants !== undefined) patch.variants = normalizeVariantsList(body.variants);
    if (body.storageInstructions !== undefined) patch.storageInstructions = sanitizeMedicalText(body.storageInstructions, 300);
    if (body.warnings !== undefined) patch.warnings = cleanList(body.warnings, 10, 260) || [];
    if (body.seoTitle !== undefined) patch.seoTitle = sanitizeMedicalText(body.seoTitle, 80);
    if (body.seoDescription !== undefined) patch.seoDescription = sanitizeMedicalText(body.seoDescription, 180);
  }

  if (incomingAi) {
    patch.aiVerification = {
      ...incomingAi,
      hasAiContent,
      approvalStatus,
      ...(isApproved
        ? {
            approvedBy: incomingAi.approvedBy || reqUser?.email || reqUser?.name || 'Admin',
            approvedAt: incomingAi.approvedAt || new Date().toISOString(),
          }
        : {}),
      ...(isRejected
        ? {
            rejectedBy: incomingAi.rejectedBy || reqUser?.email || reqUser?.name || 'Admin',
            rejectedAt: incomingAi.rejectedAt || new Date().toISOString(),
          }
        : {}),
    };
  }

  if (isPendingReview) {
    patch.isActive = false;
    patch.verificationStatus = 'pending_review';
  } else if (isApproved) {
    patch.verificationStatus = 'approved';
  }

  return { patch, isPendingReview };
}

// Upload directory setup (used for local fallback & cleanup of legacy /uploads files)
const uploadDir = path.join(__dirname, '../uploads');
try {
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }
} catch (e) {
  // Ignore in read-only environment
}

// Use memoryStorage so serverless/read-only environments never fail on disk writes
const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  const allowedExts = ['.jpg', '.jpeg', '.jfif', '.png', '.webp', '.gif', '.avif', '.bmp'];
  const ext = path.extname(file.originalname || '').toLowerCase();
  const allowedMimes = [
    'image/jpeg',
    'image/jpg',
    'image/pjpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/avif',
    'image/bmp',
    'image/x-ms-bmp',
  ];
  const mime = (file.mimetype || '').toLowerCase();
  if (allowedMimes.includes(mime) || mime.startsWith('image/') || allowedExts.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid image file format. Supported formats: JPG, JPEG, PNG, WEBP, GIF, AVIF, BMP'));
  }
};

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB per file
  fileFilter,
});

const getMimeFromFile = (file) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (file.mimetype && file.mimetype.startsWith('image/') && file.mimetype !== 'application/octet-stream') {
    return file.mimetype === 'image/jpg' ? 'image/jpeg' : file.mimetype;
  }
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.gif') return 'image/gif';
  if (ext === '.avif') return 'image/avif';
  if (ext === '.bmp') return 'image/bmp';
  return 'image/jpeg';
};

const uploadBufferToCloudinary = (buffer, options) => {
  return new Promise((resolve, reject) => {
    const cfg = typeof cloudinary.config === 'function' ? cloudinary.config() : {};
    if (!cfg?.cloud_name || !cfg?.api_key || !cfg?.api_secret) {
      return reject(new Error('Cloudinary credentials not configured'));
    }
    if (!cloudinary?.uploader || typeof cloudinary.uploader.upload_stream !== 'function') {
      return reject(new Error('Cloudinary upload_stream not available'));
    }

    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('Cloudinary upload timed out'));
      }
    }, 15000);

    const stream = cloudinary.uploader.upload_stream(options, (error, result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) return reject(error);
      if (!result || !result.secure_url) return reject(new Error('No URL returned from Cloudinary'));
      resolve(result);
    });

    stream.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });

    stream.end(buffer);
  });
};

// Helper to escape special regex characters to prevent syntax crashes and ReDoS
const escapeRegex = (str) => {
  if (!str) return '';
  return str.toString().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

// Cache for metadata filters to deliver 1ms instant responses
let metaFiltersCache = null;
let metaFiltersCacheTime = 0;
const META_CACHE_TTL = 10 * 60 * 1000; // 10 minutes

// @desc    Get metadata filters (distinct companies, forms, categories)
// @route   GET /api/products/meta/filters
// @access  Public
router.get('/meta/filters', async (req, res) => {
  try {
    const now = Date.now();
    if (metaFiltersCache && (now - metaFiltersCacheTime < META_CACHE_TTL)) {
      return res.json(metaFiltersCache);
    }

    const [companiesRaw, brandsRaw, formsRaw, categoriesRaw] = await Promise.all([
      Product.distinct('company').catch(() => []),
      Product.distinct('brand').catch(() => []),
      Product.distinct('form').catch(() => []),
      Product.distinct('category').catch(() => []),
    ]);

    const isMedicineOrProduct = (name, maxLen = 40) => {
      if (!name || typeof name !== 'string') return true;
      const clean = name.trim();
      if (clean.length < 2 || clean.length > maxLen) return true;
      if (/\b(tab|tablets?|cap|capsules?|inj|injection|syp|syrup|drop|drops|cream|gel|soap|susp|lotion|solution|powder|spray|wash|vial|amp|mouthwash|pads?|diaper|bandage|ointment|oint)\b/i.test(clean)) return true;
      if (/\b\d+\s*(ml|gm|mg|mcg|iu|dt|sr|er|cr|pr|xl|ds|od|md)\b/i.test(clean)) return true;
      if (/\d+\/\d+|\(\d+/i.test(clean)) return true;
      if (/\d/.test(clean)) return true;
      return false;
    };

    const normalizeSpace = (v) => String(v || '').trim().replace(/\s+/g, ' ');
    const isAllCapsName = (s) => s.length > 3 && s === s.toUpperCase() && /[A-Z]/.test(s);

    const cleanList = (arr) => {
      if (!Array.isArray(arr)) return [];
      const map = new Map();
      arr.forEach((item) => {
        if (item === null || item === undefined) return;
        const clean = normalizeSpace(item);
        if (!clean) return;
        const key = clean.toLowerCase();
        const prev = map.get(key);
        if (!prev || (isAllCapsName(prev) && !isAllCapsName(clean))) {
          map.set(key, clean);
        }
      });
      return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
    };

    const cleanPharmaBrands = (arr, maxLen = 40) => {
      if (!Array.isArray(arr)) return [];
      const map = new Map();
      arr.forEach((item) => {
        if (item === null || item === undefined) return;
        const clean = String(item).trim();
        if (isMedicineOrProduct(clean, maxLen)) return;
        
        const lower = clean.toLowerCase();
        if (!map.has(lower)) {
          let formatted = clean === clean.toUpperCase() && clean.length > 3
            ? clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase()
            : clean;

          if (lower === 'daxia') formatted = 'Daxia Healthcare';
          if (lower === 'zydus') formatted = 'Zydus Cadila';
          if (lower === 'troikaa') formatted = 'Troikaa Pharmaceuticals';
          if (lower === 'biochem') formatted = 'Biochem';
          map.set(lower, formatted);
        }
      });
      return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
    };

    const companies = cleanPharmaBrands(companiesRaw, 80);
    const brands = cleanPharmaBrands(brandsRaw, 48);
    const forms = cleanList(formsRaw);
    const categories = cleanList(categoriesRaw);

    const payload = {
      success: true,
      companies: companies.length > 0 ? companies : ['Abbott', 'Alkem', 'Aristo', 'Biochem', 'Cadila', 'Cipla', 'Daxia Healthcare', 'Dr. Morepen', 'Glenmark', 'Intas', 'Ipca', 'Lupin', 'Macleods', 'Mankind', 'Sun Pharma', 'Torrent', 'Troikaa Pharmaceuticals', 'Zydus Cadila'],
      brands: brands.length > 0 ? brands : ['Abbott', 'Alkem', 'Aristo', 'Biochem', 'Cipla', 'Daxia Healthcare', 'Dr. Morepen', 'Glenmark', 'Intas', 'Ipca', 'Lupin', 'Macleods', 'Mankind', 'Sun Pharma', 'Torrent', 'Troikaa Pharmaceuticals', 'Zydus Cadila'],
      forms: forms.length > 0 ? forms : ['Tablet', 'Capsule', 'Syrup', 'Injection', 'Ointment', 'Suspension', 'Drops'],
      categories: categories.length > 0 ? categories : ['Pharmaceutical Formulations', 'Antibiotics & Anti-infectives', 'Cardiovascular & Diabetes', 'Gastroenterology', 'Respiratory Care'],
    };

    metaFiltersCache = payload;
    metaFiltersCacheTime = Date.now();

    res.json(payload);
  } catch (error) {
    console.error('Filter meta error:', error);
    // Never return 500 error on filter metadata - serve verified defaults
    res.json({
      success: true,
      companies: ['Abbott', 'Alkem', 'Aristo', 'Biochem', 'Cadila', 'Cipla', 'Daxia Healthcare', 'Dr. Morepen', 'Glenmark', 'Intas', 'Ipca', 'Lupin', 'Macleods', 'Mankind', 'Sun Pharma', 'Torrent', 'Troikaa Pharmaceuticals', 'Zydus Cadila'],
      brands: ['Abbott', 'Alkem', 'Aristo', 'Biochem', 'Cipla', 'Daxia Healthcare', 'Dr. Morepen', 'Glenmark', 'Intas', 'Ipca', 'Lupin', 'Macleods', 'Mankind', 'Sun Pharma', 'Torrent', 'Troikaa Pharmaceuticals', 'Zydus Cadila'],
      forms: ['Tablet', 'Capsule', 'Syrup', 'Injection', 'Ointment', 'Suspension', 'Drops'],
      categories: ['Pharmaceutical Formulations', 'Antibiotics & Anti-infectives', 'Cardiovascular & Diabetes', 'Gastroenterology', 'Respiratory Care'],
    });
  }
});

// Helper function to search medicine images on the web
const searchWebMedicineImages = (query) => {
  return new Promise((resolve) => {
    try {
      const clean = (query || '')
        .replace(/\(\s*\d+\s*[\*xX]\s*\d+.*?\)/gi, '')
        .replace(/\b\d+\s*[\*xX]\s*\d+\b/gi, '')
        .replace(/\(\s*(GREEN|WHITE|RED|BLUE|YELLOW)\s*\)/gi, '')
        .replace(/[()]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      const searchQuery = `${clean} medicine packaging`;
      const url = `https://www.bing.com/images/search?q=${encodeURIComponent(searchQuery)}&form=HDRSC2&first=1`;

      const req = https.get(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        },
        timeout: 6000
      }, (resp) => {
        let body = '';
        resp.on('data', chunk => body += chunk);
        resp.on('end', () => {
          const escapedMatches = [...body.matchAll(/murl&quot;:&quot;(https?:\/\/[^&]+)&quot;/g)].map(m => m[1]);
          const jsonMatches = [...body.matchAll(/"murl"\s*:\s*"(https?:\/\/[^"]+)"/g)].map(m => m[1]);
          const allMatches = [...new Set([...escapedMatches, ...jsonMatches])];
          const cleanImgs = allMatches.filter(u =>
            !u.includes('vector') &&
            !u.includes('icon') &&
            !u.includes('logo') &&
            (u.endsWith('.jpg') || u.endsWith('.jpeg') || u.endsWith('.png') || u.endsWith('.webp') || u.includes('gumlet.io') || u.includes('imimg.com') || u.includes('daxia') || u.includes('zeelab'))
          );
          resolve(cleanImgs.slice(0, 8));
        });
      });
      req.on('timeout', () => { req.destroy(); resolve([]); });
      req.on('error', () => resolve([]));
    } catch {
      resolve([]);
    }
  });
};

// @desc    Auto-search web for authentic medicine packaging photos
// @route   GET /api/products/search-medicine-images
// @access  Private/Admin
router.get('/search-medicine-images', protect, adminOnly, async (req, res) => {
  try {
    const { query } = req.query;
    if (!query || !query.trim()) {
      return res.status(400).json({ success: false, message: 'Search query is required' });
    }
    const images = await searchWebMedicineImages(query.trim());
    res.json({
      success: true,
      query,
      images,
    });
  } catch (error) {
    console.error('Image search error:', error);
    res.status(500).json({ success: false, message: 'Error searching medicine photos', error: error.message });
  }
});

// @desc    Fast real-time product summary statistics (0ms indexed metadata)
// @route   GET /api/products/stats
// @access  Public / Admin
router.get('/stats', async (req, res) => {
  try {
    const [totalProducts, activeProducts, outOfStock, ourProducts, featuredProducts] = await Promise.all([
      Product.countDocuments(),
      Product.countDocuments({ isActive: { $ne: false } }),
      Product.countDocuments({ $or: [{ inStock: false }, { stockQuantity: { $lte: 0 } }] }),
      Product.countDocuments({ isOurProduct: true, manufacturer: { $regex: /niyansh/i } }),
      Product.countDocuments({ featured: true })
    ]);
    res.json({
      success: true,
      totalProducts,
      activeProducts,
      outOfStock,
      ourProducts,
      featuredProducts
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @desc    Admin: Get all products with full filters and summary statistics
// @route   GET /api/products/admin/all
// @access  Private/Admin
router.get('/admin/all', protect, adminOnly, async (req, res) => {
  try {
    const { search, category, inStock, isActive, sort, page = 1, limit = 50 } = req.query;
    const query = {};

    if (search && search.trim() !== '') {
      const escaped = escapeRegex(search.trim());
      query.$or = [
        { name: { $regex: escaped, $options: 'i' } },
        { brand: { $regex: escaped, $options: 'i' } },
        { company: { $regex: escaped, $options: 'i' } },
        { sku: { $regex: escaped, $options: 'i' } },
        { composition: { $regex: escaped, $options: 'i' } },
        { category: { $regex: escaped, $options: 'i' } },
      ];
    }

    if (category && category !== 'All' && category.trim() !== '') {
      query.category = { $regex: `^${escapeRegex(category.trim())}$`, $options: 'i' };
    }

    if (inStock !== undefined && inStock !== 'All' && inStock !== '') {
      query.inStock = inStock === 'true' || inStock === true;
    }

    if (isActive !== undefined && isActive !== 'All' && isActive !== '') {
      query.isActive = isActive === 'true' || isActive === true;
    }

    let sortOptions = { createdAt: -1 };
    if (sort === 'priceAsc') sortOptions = { price: 1 };
    else if (sort === 'priceDesc') sortOptions = { price: -1 };
    else if (sort === 'nameAsc') sortOptions = { name: 1 };
    else if (sort === 'nameDesc') sortOptions = { name: -1 };
    else if (sort === 'stockAsc') sortOptions = { stockQuantity: 1 };
    else if (sort === 'stockDesc') sortOptions = { stockQuantity: -1 };

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, parseInt(limit, 10) || 50);
    const skip = (pageNum - 1) * limitNum;

    const [products, total, totalProductsCount, activeCount, outOfStockCount, categoriesList, featuredCount, recentProducts] =
      await Promise.all([
        Product.find(query).sort(sortOptions).skip(skip).limit(limitNum).lean(),
        Product.countDocuments(query),
        Product.countDocuments(),
        Product.countDocuments({ isActive: { $ne: false } }),
        Product.countDocuments({ $or: [{ inStock: false }, { stockQuantity: { $lte: 0 } }] }),
        Product.distinct('category'),
        Product.countDocuments({ featured: true }),
        Product.find().sort({ createdAt: -1 }).limit(5).select('name brand sku price mrp inStock stockQuantity createdAt').lean(),
      ]);

    // Sanitize products so UI never receives dirty 'NULL' or 'undefined' values
    const cleanedProducts = products.map((p) => sanitizeProduct(p, { preserveRawPrice: true }));

    // Auto-repair any legacy dirty 'NULL' category records in MongoDB collection asynchronously
    Product.updateMany(
      { category: { $in: ['NULL', 'null', 'undefined', null, ''] } },
      { $set: { category: 'Pharma Products' } }
    ).catch(() => {});

    res.json({
      success: true,
      products: cleanedProducts,
      total,
      page: pageNum,
      pages: Math.ceil(total / limitNum),
      stats: {
        totalProducts: totalProductsCount,
        activeProducts: activeCount,
        outOfStock: outOfStockCount,
        totalCategories: categoriesList.length,
        featuredProducts: featuredCount,
      },
      categories: categoriesList,
      recentProducts,
    });
  } catch (error) {
    console.error('Admin all products error:', error);
    res.status(500).json({ success: false, message: 'Server error fetching admin products', error: error.message });
  }
});

// @desc    Upload multiple product photos (Cloudinary with persistent Data URL fallback)
// @route   POST /api/products/upload
// @access  Private/Admin
router.post('/upload', protect, adminOnly, (req, res) => {
  upload.array('photos', 10)(req, res, async function (err) {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ success: false, message: 'Photo size exceeds 10MB limit.' });
      }
      return res.status(400).json({ success: false, message: `Upload error: ${err.message}` });
    } else if (err) {
      return res.status(400).json({ success: false, message: err.message || 'File upload failed' });
    }

    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ success: false, message: 'No image files provided' });
    }

    const urls = [];
    const storagesUsed = new Set();

    for (const file of req.files) {
      if (!file.buffer || file.buffer.length === 0) continue;

      try {
        // Primary: Upload to Cloudinary with auto-compression, auto WebP format, and 1200px limit
        const ctxParts = [];
        if (req.body?.productName) ctxParts.push(`product_name=${String(req.body.productName).replace(/[|=]/g, ' ').trim()}`);
        if (req.body?.sku) ctxParts.push(`sku=${String(req.body.sku).replace(/[|=]/g, ' ').trim()}`);
        const result = await uploadBufferToCloudinary(file.buffer, {
          folder: 'niyansh_pharma/products',
          resource_type: 'image',
          ...(ctxParts.length ? { context: ctxParts.join('|') } : {}),
          transformation: [
            { width: 1200, height: 1200, crop: 'limit' },
            { quality: 'auto:good' },
            { fetch_format: 'auto' }
          ]
        });

        urls.push(result.secure_url);
        storagesUsed.add('cloudinary');
      } catch (cloudErr) {
        console.warn('Cloudinary upload warning, using persistent fallback:', cloudErr.message);

        // Fallback 1: Persistent Base64 Data URL stored in MySQL (<= 5 MB) so redeploys never wipe images
        if (file.buffer.length <= 5 * 1024 * 1024) {
          const mime = getMimeFromFile(file);
          urls.push(`data:${mime};base64,${file.buffer.toString('base64')}`);
          storagesUsed.add('data_url');
        } else {
          // Fallback 2: Save to local uploads directory
          try {
            if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
            const mime = getMimeFromFile(file);
            const ext = mime === 'image/png' ? '.png' : mime === 'image/webp' ? '.webp' : mime === 'image/gif' ? '.gif' : '.jpg';
            const filename = `prod-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
            fs.writeFileSync(path.join(uploadDir, filename), file.buffer);
            urls.push(`/uploads/${filename}`);
            storagesUsed.add('local_fallback');
          } catch (fsErr) {
            console.error('Local fallback write failed:', fsErr.message);
          }
        }
      }
    }

    if (urls.length === 0) {
      return res.status(502).json({
        success: false,
        message: 'Could not store uploaded photo(s). Please try a smaller image (under 2 MB) or paste an image URL.',
      });
    }

    const storage = storagesUsed.size === 1 ? [...storagesUsed][0] : 'mixed';
    res.json({ success: true, urls, count: urls.length, storage });
  });
});

// @desc    Get all public products with filtering, search, sorting and pagination
// @route   GET /api/products
// @access  Public
router.get('/', optionalProtect, async (req, res) => {
  try {
    const {
      search,
      category,
      brand,
      company,
      form,
      inStock,
      sort,
      page = 1,
      limit = 12,
      maxPrice,
      minPrice,
      featured,
      isOurProduct,
      includeInactive,
    } = req.query;

    const query = {};

    // By default, only show active products on public pages
    if (includeInactive !== 'true') {
      query.isActive = { $ne: false };
    }

    // Featured filter
    if (featured === 'true' || featured === true) {
      query.featured = true;
    }

    // Our Products filter - strictly Niyansh Pharma manufactured products only
    if (isOurProduct === 'true' || isOurProduct === true) {
      query.isOurProduct = true;
      query.manufacturer = { $regex: /niyansh/i };
    }

    // Search filter across text fields
    if (search && search.trim() !== '') {
      const escapedSearch = escapeRegex(search.trim());
      const searchRegex = { $regex: escapedSearch, $options: 'i' };
      query.$or = [
        { name: searchRegex },
        { brand: searchRegex },
        { company: searchRegex },
        { composition: searchRegex },
        { description: searchRegex },
        { sku: searchRegex },
        { form: searchRegex },
        { strength: searchRegex },
        { therapeuticCategory: searchRegex },
      ];
    }

    // Helper to append $or conditions without clobbering existing $or (e.g. search)
    const addAndCondition = (cond) => {
      if (!cond) return;
      if (query.$or) {
        query.$and = query.$and || [];
        query.$and.push({ $or: query.$or }, cond);
        delete query.$or;
      } else if (query.$and) {
        query.$and.push(cond);
      } else {
        Object.assign(query, cond);
      }
    };

    // Company filter (supports comma-separated list)
    if (company && company.trim() !== '') {
      const companyList = company.split(',').map((c) => c.trim()).filter(Boolean);
      if (companyList.length > 1) {
        query.company = { $in: companyList.map((c) => new RegExp(`^${escapeRegex(c)}$`, 'i')) };
      } else if (companyList.length === 1) {
        query.company = { $regex: `^${escapeRegex(companyList[0])}$`, $options: 'i' };
      }
    }

    // Category filter (supports comma-separated list & broad Home-page category aliases)
    if (category && category.trim() !== '') {
      const categoryList = category.split(',').map((c) => c.trim()).filter(Boolean);
      const buildCategoryClause = (catName) => {
        const lower = catName.toLowerCase();
        if (lower === 'pharma products') {
          return {
            category: {
              $regex: 'Pharmaceutical|Formulations|Antibiotics|Cardiovascular|Gastroenterology|Respiratory|Biosimilars|Critical Care|Hospital Care|Pain Management|Generics|Biologics|Diagnostics|Ophthalmology|Anti-infectives|NDDS|Pharma Products',
              $options: 'i',
            },
          };
        }
        if (lower === 'otc products') {
          return {
            $or: [
              { category: { $regex: 'Consumer Health|Cosmeceuticals|Ayurveda|Topicals|OTC Products', $options: 'i' } },
              { form: { $regex: '^(Cream|Ointment|Soap|Lotion|Oil|Gel|Drops|Spray|Powder)$', $options: 'i' } },
            ],
          };
        }
        if (lower === 'injectables') {
          return {
            $or: [
              { category: { $regex: 'Injectables|IV Fluids|Critical Care', $options: 'i' } },
              { form: { $regex: '^(Injection|IV Fluid)$', $options: 'i' } },
            ],
          };
        }
        return { category: { $regex: `^${escapeRegex(catName)}$`, $options: 'i' } };
      };

      if (categoryList.length === 1) {
        addAndCondition(buildCategoryClause(categoryList[0]));
      } else if (categoryList.length > 1) {
        const allExact = categoryList.every((c) => !['pharma products', 'otc products', 'injectables'].includes(c.toLowerCase()));
        if (allExact) {
          query.category = { $in: categoryList.map((c) => new RegExp(`^${escapeRegex(c)}$`, 'i')) };
        } else {
          addAndCondition({ $or: categoryList.map(buildCategoryClause) });
        }
      }
    }

    // Brand filter (supports comma-separated list)
    if (brand && brand.trim() !== '') {
      const brandList = brand.split(',').map((b) => b.trim()).filter(Boolean);
      if (brandList.length > 1) {
        query.brand = { $in: brandList.map((b) => new RegExp(`^${escapeRegex(b)}$`, 'i')) };
      } else if (brandList.length === 1) {
        query.brand = { $regex: `^${escapeRegex(brandList[0])}$`, $options: 'i' };
      }
    }

    // Form filter (supports comma-separated list)
    if (form && form.trim() !== '') {
      const formList = form.split(',').map((f) => f.trim()).filter(Boolean);
      if (formList.length > 1) {
        query.form = { $in: formList.map((f) => new RegExp(`^${escapeRegex(f)}$`, 'i')) };
      } else if (formList.length === 1) {
        query.form = { $regex: `^${escapeRegex(formList[0])}$`, $options: 'i' };
      }
    }

    // Price range filters
    if (minPrice || maxPrice) {
      query.price = {};
      if (minPrice) query.price.$gte = parseFloat(minPrice);
      if (maxPrice) query.price.$lte = parseFloat(maxPrice);
    }

    // Stock filter
    if (inStock !== undefined && inStock !== '') {
      query.inStock = inStock === 'true' || inStock === true;
    }

    // Sorting options
    let sortOptions = {};
    if (sort === 'priceAsc') {
      sortOptions.price = 1;
    } else if (sort === 'priceDesc') {
      sortOptions.price = -1;
    } else if (sort === 'nameAsc') {
      sortOptions.name = 1;
    } else if (sort === 'nameDesc') {
      sortOptions.name = -1;
    } else if (sort === 'popular') {
      sortOptions.featured = -1;
      sortOptions.createdAt = -1;
    } else {
      sortOptions.createdAt = -1; // Default: newest first
    }

    // Pagination
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, parseInt(limit, 10) || 12);
    const skip = (pageNum - 1) * limitNum;

    let findQuery = Product.find(query).sort(sortOptions).skip(skip).limit(limitNum);
    if (req.query.fields === 'catalog') {
      findQuery = findQuery.select('name slug brand company category subCategory sku price mrp stockQuantity inStock packing composition form manufacturer rackId batchNumber hsnCode purchaseGst salesGst gstRate expiryDate scheme qualitySpecs unitsPerBox minReorderQty imageUrl images featured isOurProduct isActive verificationStatus strength therapeuticCategory uses keyFeatures variants packagingInfo storageInstructions warnings prescriptionRequired scheduleCategory seoTitle seoDescription extractedOcrText imageHashes aiVerification description');
    }

    const skipStats = req.query.skipStats === 'true';

    let total = 0;
    let rawProducts = [];
    let activeCount = 0;
    let outOfStockCount = 0;
    let featuredCount = 0;

    if (skipStats) {
      [total, rawProducts] = await Promise.all([
        Product.countDocuments(query),
        findQuery.lean(),
      ]);
    } else {
      [total, rawProducts, activeCount, outOfStockCount, featuredCount] = await Promise.all([
        Product.countDocuments(query),
        findQuery.lean(),
        Product.countDocuments({ ...query, isActive: { $ne: false } }),
        Product.countDocuments({ ...query, $or: [{ inStock: false }, { stockQuantity: { $lte: 0 } }] }),
        Product.countDocuments({ ...query, featured: true })
      ]);
    }

    const products = rawProducts.map((p) => applyPtrVisibilityToProduct(sanitizeProduct(p), req.user));

    res.json({
      success: true,
      products,
      page: pageNum,
      pages: Math.ceil(total / limitNum),
      total,
      ...(skipStats
        ? {}
        : {
            stats: {
              totalProducts: total,
              activeProducts: activeCount,
              outOfStock: outOfStockCount,
              featuredProducts: featuredCount
            }
          }),
    });
  } catch (error) {
    console.error('Get products error:', error);
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// ========================================================
// CUSTOM FIELD DEFINITIONS (ADMIN DYNAMIC FIELDS)
// ========================================================

// @desc    Get all custom field definitions
// @route   GET /api/products/custom-fields
// @access  Public / Admin
router.get('/custom-fields', async (req, res) => {
  try {
    const fields = await CustomFieldDef.find().sort({ order: 1, createdAt: 1 });
    res.json({ success: true, fields });
  } catch (error) {
    console.error('Error fetching custom fields:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Add or update a custom field definition
// @route   POST /api/products/custom-fields
// @access  Private / Admin
router.post('/custom-fields', protect, adminOnly, checkPermission('canManageProducts'), async (req, res) => {
  try {
    const { fieldName, fieldType = 'text', isRequired = false, placeholder = '', options = [] } = req.body;
    if (!fieldName || !fieldName.trim()) {
      return res.status(400).json({ success: false, message: 'Field name is required' });
    }
    const cleanKey = fieldName.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
    
    const count = await CustomFieldDef.countDocuments();
    const field = await CustomFieldDef.findOneAndUpdate(
      { fieldKey: cleanKey },
      {
        fieldKey: cleanKey,
        fieldName: fieldName.trim(),
        fieldType,
        isRequired: Boolean(isRequired),
        placeholder: placeholder ? placeholder.trim() : '',
        options: Array.isArray(options) ? options : [],
        order: count,
      },
      { upsert: true, new: true }
    );
    res.status(201).json({ success: true, field });
  } catch (error) {
    console.error('Error creating custom field:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Delete a custom field definition
// @route   DELETE /api/products/custom-fields/:key
// @access  Private / Admin
router.delete('/custom-fields/:key', protect, adminOnly, checkPermission('canManageProducts'), async (req, res) => {
  try {
    await CustomFieldDef.deleteOne({ fieldKey: req.params.key });
    res.json({ success: true, message: `Field ${req.params.key} deleted successfully` });
  } catch (error) {
    console.error('Error deleting custom field:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Delete ALL products from catalog (SuperAdmin / canClearDatabase permission only + explicit confirmation)
// @route   DELETE /api/products/clear-all
// @access  Private / Admin
router.delete('/clear-all', protect, adminOnly, checkPermission('canClearDatabase'), async (req, res) => {
  try {
    const confirmPhrase = req.body?.confirmWipe || req.headers['x-confirm-wipe'];
    if (confirmPhrase !== 'PERMANENTLY_DELETE_ALL_PRODUCTS') {
      return res.status(400).json({
        success: false,
        message: 'Catalog wipe blocked: explicit confirmation token is required. No products were deleted.',
      });
    }

    const result = await Product.deleteMany({});
    invalidateSitemapCache();
    console.log(`[ADMIN ACTION] Cleared all products from database by ${req.user.name} (${req.user.email}). Count: ${result.deletedCount}`);

    logAuditEvent({
      req,
      action: 'DELETE',
      category: 'PRODUCT',
      details: `Cleared all ${result.deletedCount} products from catalog via explicit confirmation.`
    });

    res.json({
      success: true,
      message: `All ${result.deletedCount} products have been deleted successfully.`,
      deletedCount: result.deletedCount,
    });
  } catch (error) {
    console.error('Clear all products error:', error);
    res.status(500).json({ success: false, message: 'Server error clearing products', error: error.message });
  }
});

// @route   POST /api/products/sync-batch
// @desc    High-speed chunked upsert for live catalog sync
// @access  Private / SuperAdmin Only
router.post('/sync-batch', protect, superAdminOnly, async (req, res) => {
  try {
    const { companies, products, secret, clearProducts, confirmFullReplace } = req.body;
    if (secret !== 'niyansh_sync_2026') {
      return res.status(401).json({ success: false, message: 'Invalid sync secret' });
    }

    if (clearProducts) {
      if (confirmFullReplace !== 'CONFIRM_FULL_CATALOG_REPLACE' || !Array.isArray(products) || products.length < 100) {
        return res.status(400).json({
          success: false,
          message: 'Blocked destructive clearProducts during sync-batch: requires confirmFullReplace="CONFIRM_FULL_CATALOG_REPLACE" and at least 100 replacement products in the same request.',
        });
      }
      await Product.deleteMany({});
      console.log('Cleared existing products for explicitly confirmed full catalog replace');
    }

    let compCount = 0;
    if (Array.isArray(companies) && companies.length > 0) {
      try {
        const compOps = companies.map(c => {
          const compData = { ...c };
          const compId = compData._id;
          delete compData._id;
          return {
            updateOne: {
              filter: compId ? { _id: compId } : { name: c.name },
              update: { $set: { ...compData, isPublished: true, isVerified: true } },
              upsert: true
            }
          };
        });
        await Company.bulkWrite(compOps, { ordered: false });
        compCount = companies.length;
      } catch (cErr) {
        console.warn('Sync batch companies error:', cErr.message);
      }
    }

    let prodCount = 0;
    if (Array.isArray(products) && products.length > 0) {
      try {
        const prodOps = products.map(p => {
          const prodData = { ...p };
          const prodId = prodData._id;
          delete prodData._id;
          prodData.isOurProduct = isNiyanshManufacturer(prodData.manufacturer);
          return {
            updateOne: {
              filter: prodId ? { _id: prodId } : { name: p.name, company: p.company },
              update: { $set: prodData },
              upsert: true
            }
          };
        });
        await Product.bulkWrite(prodOps, { ordered: false });
        prodCount = products.length;
      } catch (pErr) {
        console.warn('Sync batch products error:', pErr.message);
      }
    }

    const totalInDb = await Product.countDocuments();
    if (clearProducts || compCount > 0 || prodCount > 0) {
      invalidateSitemapCache();
      notifyIndexNow(['/products', '/companies', '/sitemap.xml']);
    }
    res.json({
      success: true,
      companiesSynced: compCount,
      productsSynced: prodCount,
      totalInDatabase: totalInDb
    });
  } catch (error) {
    console.error('Sync batch endpoint error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   ALL /api/products/sync-catalog
// @desc    Synchronize full 9,560+ catalog into MongoDB
// @access  Private / Admin with canBulkImport
router.all('/sync-catalog', protect, adminOnly, checkPermission('canBulkImport'), async (req, res) => {
  try {
    let productsData = [];
    let companiesData = [];
    let errorDetails = null;

    try {
      const catalog = require('../data/catalogData');
      productsData = catalog.products || [];
      companiesData = catalog.companies || [];
    } catch (e) {
      errorDetails = {
        message: e.message,
        stack: e.stack
      };
      console.warn('Could not load catalogData.js:', e.message);
    }

    if (!productsData || productsData.length === 0) {
      let debugInfo = {};
      try { debugInfo.cwd = process.cwd(); } catch(e){}
      try { debugInfo.dirname = __dirname; } catch(e){}
      try { debugInfo.dirContents = fs.readdirSync(path.join(__dirname, '../data')); } catch(e){ debugInfo.dirErr = e.message; }
      return res.status(404).json({
        success: false,
        message: 'catalogData.js could not be loaded on server',
        loadError: errorDetails,
        debug: debugInfo
      });
    }

    let compCount = 0;
    if (companiesData && companiesData.length > 0) {
      try {
        const compOps = companiesData.map(c => ({
          updateOne: {
            filter: { name: c.name },
            update: { $set: { ...c, isPublished: true, isVerified: true } },
            upsert: true
          }
        }));
        await Company.bulkWrite(compOps, { ordered: false });
        compCount = companiesData.length;
      } catch (cErr) {
        console.warn('Sync companies notice:', cErr.message);
      }
    }

    const BATCH_SIZE = 1500;
    for (let i = 0; i < productsData.length; i += BATCH_SIZE) {
      const chunk = productsData.slice(i, i + BATCH_SIZE);
      const bulkOps = chunk.map(p => ({
        updateOne: {
          filter: { sku: p.sku },
          update: { $set: { ...p, isOurProduct: isNiyanshManufacturer(p.manufacturer) } },
          upsert: true
        }
      }));
      await Product.bulkWrite(bulkOps, { ordered: false });
    }

    const totalCount = await Product.countDocuments();
    res.json({
      success: true,
      message: `Full catalog synced: ${productsData.length} records processed. Current database total: ${totalCount} products.`,
      companiesSynced: compCount,
      totalProducts: totalCount
    });
  } catch (error) {
    console.error('Catalog sync error:', error);
    res.status(500).json({ success: false, message: 'Server error during catalog sync', error: error.message });
  }
});

// Helper: Extract Cloudinary public_id from secure_url
function extractCloudinaryPublicId(url = '') {
  const m = String(url).match(/\/upload\/(?:v\d+\/)?(.+?)(?:\.[a-z0-9]+)?(?:\?.*)?$/i);
  return m ? m[1] : '';
}

// Helper: Score how well a detected medicine name matches a catalog product
function scoreMedicineMatch(detectedName, productName) {
  const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const tokens = (s) =>
    String(s || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
      .split(/\s+/)
      .filter((t) => t.length >= 2 && !['tab', 'tabs', 'tablet', 'tablets', 'cap', 'caps', 'capsule', 'capsules', 'syp', 'syrup', 'inj', 'mg', 'ml', 'gm'].includes(t));

  const dNorm = norm(detectedName);
  const pNorm = norm(productName);
  if (!dNorm || !pNorm) return 0;
  if (dNorm === pNorm) return 1.0;
  if (pNorm.includes(dNorm) || dNorm.includes(pNorm)) return 0.9;

  const dToks = tokens(detectedName);
  const pToks = tokens(productName);
  if (dToks.length === 0 || pToks.length === 0) return 0;

  let hits = 0;
  for (const dt of dToks) {
    if (pToks.some((pt) => pt === dt || (dt.length >= 4 && pt.includes(dt)) || (pt.length >= 4 && dt.includes(pt)))) {
      hits += 1;
    }
  }
  if (hits === 0) return 0;
  const firstWordBoost = dToks[0] && pToks[0] && (pToks[0] === dToks[0] || pToks[0].startsWith(dToks[0])) ? 0.15 : 0;
  return Math.min(0.95, (hits / Math.max(dToks.length, 1)) * 0.75 + (hits / Math.max(pToks.length, 1)) * 0.25 + firstWordBoost);
}

// @desc    List unlinked Cloudinary product photos so Admin can recover/assign them
// @route   GET /api/products/cloudinary-unlinked
// @access  Private / Admin
router.get('/cloudinary-unlinked', protect, adminOnly, async (req, res) => {
  try {
    const allResources = [];
    let cursor = undefined;
    let guard = 0;
    do {
      const resp = await cloudinary.api.resources({
        type: 'upload',
        prefix: 'niyansh_pharma',
        max_results: 500,
        context: true,
        ...(cursor ? { next_cursor: cursor } : {})
      });
      if (Array.isArray(resp.resources)) {
        allResources.push(...resp.resources);
      }
      cursor = resp.next_cursor;
      guard += 1;
    } while (cursor && guard < 20);

    const products = await Product.find({}, '_id name sku imageUrl images packing company');
    const linkedPublicIds = new Set();
    const linkedUrls = new Set();

    for (const p of products) {
      const urls = [p.imageUrl, ...(Array.isArray(p.images) ? p.images : [])].filter(Boolean);
      for (const u of urls) {
        const s = String(u).trim();
        if (s.includes('cloudinary.com')) {
          linkedUrls.add(s);
          const pid = extractCloudinaryPublicId(s);
          if (pid) linkedPublicIds.add(pid);
        }
      }
    }

    const unlinked = allResources
      .filter((r) => !linkedUrls.has(r.secure_url) && !linkedPublicIds.has(r.public_id))
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .map((r) => ({
        public_id: r.public_id,
        url: r.secure_url,
        created_at: r.created_at,
        bytes: r.bytes,
        context: r.context?.custom || null
      }));

    return res.json({
      success: true,
      totalCloudinary: allResources.length,
      linkedCount: allResources.length - unlinked.length,
      unlinkedCount: unlinked.length,
      unlinked
    });
  } catch (err) {
    console.error('Cloudinary unlinked error:', err);
    return res.status(500).json({ success: false, message: 'Failed to inspect Cloudinary images: ' + err.message });
  }
});

// @desc    Restore product images from repo backup JSONs (if missing in live DB)
// @route   POST /api/products/restore-from-backups
// @access  Private / Admin
router.post('/restore-from-backups', protect, adminOnly, async (req, res) => {
  try {
    const backupFiles = [
      path.join(__dirname, '../data/backup_the_4_products.json'),
      path.join(__dirname, '../data/backup_all_61_products.json'),
    ];
    const backupItems = [];
    for (const fp of backupFiles) {
      if (fs.existsSync(fp)) {
        try {
          const parsed = JSON.parse(fs.readFileSync(fp, 'utf-8'));
          if (Array.isArray(parsed)) backupItems.push(...parsed);
        } catch (_) {}
      }
    }

    const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const products = await Product.find({}, '_id name sku imageUrl images');
    const byNormName = new Map();
    const bySku = new Map();
    for (const p of products) {
      if (p.name) byNormName.set(norm(p.name), p);
      if (p.sku) bySku.set(String(p.sku).toLowerCase().trim(), p);
    }

    let restoredCount = 0;
    const restoredNames = [];
    for (const b of backupItems) {
      const bImg = (b.imageUrl && String(b.imageUrl).trim()) || '';
      if (!bImg || bImg.includes('unsplash.com') || bImg.includes('placeholder.com')) continue;
      const match = (b.sku && bySku.get(String(b.sku).toLowerCase().trim())) || byNormName.get(norm(b.name));
      if (!match) continue;
      const curImg = (match.imageUrl && String(match.imageUrl).trim()) || '';
      if (!curImg || curImg.includes('unsplash.com') || curImg.includes('placeholder.com') || curImg.startsWith('/uploads/')) {
        const imgs = Array.isArray(b.images) && b.images.length ? b.images : [bImg];
        await Product.findByIdAndUpdate(match._id, { $set: { imageUrl: bImg, images: imgs.slice(0, 5) } });
        restoredCount += 1;
        restoredNames.push(match.name);
      }
    }

    if (restoredCount > 0) {
      invalidateSitemapCache();
    }

    return res.json({
      success: true,
      message: `Restored ${restoredCount} product image(s) from backup files.`,
      restoredCount,
      restoredNames
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Backup restore failed: ' + err.message });
  }
});

// @desc    Assign Cloudinary image URL(s) to specific catalog product(s)
// @route   POST /api/products/cloudinary-assign
// @access  Private / Admin
router.post('/cloudinary-assign', protect, adminOnly, async (req, res) => {
  try {
    const { assignments = [], setPrimary = true } = req.body || {};
    if (!Array.isArray(assignments) || assignments.length === 0) {
      return res.status(400).json({ success: false, message: 'Assignments array is required.' });
    }

    let assignedCount = 0;
    const updatedProducts = [];

    for (const item of assignments) {
      const { url, productId } = item || {};
      if (!url || !productId) continue;
      const prod = await Product.findById(productId);
      if (!prod) continue;

      const existingImgs = Array.isArray(prod.images) ? prod.images.filter((u) => u && !String(u).includes('unsplash.com') && !String(u).includes('placeholder.com')) : [];
      const nextImgs = [...new Set(setPrimary ? [url, ...existingImgs] : [...existingImgs, url])].slice(0, 5);
      const curPrimary = (prod.imageUrl && String(prod.imageUrl).trim()) || '';
      const hasRealPrimary = curPrimary && !curPrimary.includes('unsplash.com') && !curPrimary.includes('placeholder.com') && !curPrimary.startsWith('/uploads/');
      const nextPrimary = setPrimary || !hasRealPrimary ? url : curPrimary;

      await Product.findByIdAndUpdate(prod._id, {
        $set: { imageUrl: nextPrimary, images: nextImgs }
      });

      // Tag Cloudinary asset with product metadata for future safety
      try {
        const pid = extractCloudinaryPublicId(url);
        if (pid && cloudinary?.uploader?.explicit) {
          await cloudinary.uploader.explicit(pid, {
            type: 'upload',
            context: `product_name=${String(prod.name || '').replace(/[|=]/g, ' ').trim()}|sku=${String(prod.sku || '').replace(/[|=]/g, ' ').trim()}`
          });
        }
      } catch (_) {}

      assignedCount += 1;
      updatedProducts.push({ _id: prod._id, name: prod.name, imageUrl: nextPrimary });
    }

    if (assignedCount > 0) {
      invalidateSitemapCache();
    }

    return res.json({
      success: true,
      message: `Assigned ${assignedCount} photo(s) to products successfully.`,
      assignedCount,
      updatedProducts
    });
  } catch (err) {
    console.error('Cloudinary assign error:', err);
    return res.status(500).json({ success: false, message: 'Assign failed: ' + err.message });
  }
});

// @desc    Permanently delete unwanted unlinked photo(s) from Cloudinary
// @route   POST /api/products/cloudinary-delete
// @access  Private / Admin
router.post('/cloudinary-delete', protect, adminOnly, async (req, res) => {
  try {
    const { public_id, public_ids } = req.body || {};
    const targets = Array.isArray(public_ids) ? public_ids : (public_id ? [public_id] : []);
    if (targets.length === 0) {
      return res.status(400).json({ success: false, message: 'public_id is required.' });
    }

    let deletedCount = 0;
    for (const pid of targets) {
      if (!pid || !String(pid).startsWith('niyansh_pharma/')) continue;
      try {
        const result = await cloudinary.uploader.destroy(String(pid));
        if (result && (result.result === 'ok' || result.result === 'not found')) {
          deletedCount += 1;
        }
      } catch (e) {
        console.warn('Cloudinary destroy notice:', e.message);
      }
    }

    return res.json({
      success: true,
      message: `Deleted ${deletedCount} unwanted photo(s) from Cloudinary.`,
      deletedCount
    });
  } catch (err) {
    console.error('Cloudinary delete error:', err);
    return res.status(500).json({ success: false, message: 'Delete failed: ' + err.message });
  }
});

// @desc    Use Gemini Vision to read medicine names on unlinked Cloudinary photos & match catalog
// @route   POST /api/products/cloudinary-ai-match
// @access  Private / Admin
router.post('/cloudinary-ai-match', protect, adminOnly, async (req, res) => {
  try {
    const { urls = [], autoApply = false } = req.body || {};
    if (!Array.isArray(urls) || urls.length === 0) {
      return res.status(400).json({ success: false, message: 'Provide an array of image URLs.' });
    }

    let apiKey = String(process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      try {
        const SiteSetting = require('../models/SiteSetting');
        const doc = await SiteSetting.findOne({ key: 'ai_credentials' });
        apiKey = String(doc?.value?.geminiApiKey || '').trim();
      } catch (_) {}
    }
    if (!apiKey) {
      return res.status(503).json({ success: false, message: 'Gemini API key is not configured in AI Settings.' });
    }

    const catalogProducts = await Product.find({}, '_id name sku packing company imageUrl images');
    const batchUrls = urls.slice(0, 10);
    const results = [];

    for (const rawUrl of batchUrls) {
      try {
        // Fetch lightweight resized version from Cloudinary for fast Vision OCR
        const fastUrl = String(rawUrl).replace('/upload/', '/upload/w_800,q_auto,f_jpg/');
        const imgResp = await fetch(fastUrl);
        if (!imgResp.ok) {
          results.push({ url: rawUrl, error: 'Failed to fetch image', matchedProduct: null, score: 0 });
          continue;
        }
        const buf = Buffer.from(await imgResp.arrayBuffer());
        const base64Data = buf.toString('base64');

        const geminiResp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{
                parts: [
                  {
                    text: 'Read the medicine/product packaging in this photo. Return ONLY valid JSON: {"medicineName":"exact brand/product name printed on pack","company":"manufacturer if visible","packing":"pack size if visible"}. If unreadable, return {"medicineName":"","company":"","packing":""}.'
                  },
                  {
                    inlineData: { mimeType: 'image/jpeg', data: base64Data }
                  }
                ]
              }],
              generationConfig: { temperature: 0.1, responseMimeType: 'application/json' }
            })
          }
        );

        const geminiJson = await geminiResp.json();
        const text = geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
        let parsed = {};
        try { parsed = JSON.parse(text); } catch (_) {}

        const detectedName = String(parsed.medicineName || '').trim();
        let bestMatch = null;
        let bestScore = 0;
        const candidates = [];

        if (detectedName) {
          for (const cp of catalogProducts) {
            const s = scoreMedicineMatch(detectedName, cp.name);
            if (s >= 0.45) {
              candidates.push({ _id: cp._id, name: cp.name, sku: cp.sku, packing: cp.packing, company: cp.company, score: Math.round(s * 100) });
              if (s > bestScore) {
                bestScore = s;
                bestMatch = cp;
              }
            }
          }
          candidates.sort((a, b) => b.score - a.score);
        }

        let autoApplied = false;
        if (autoApply && bestMatch && bestScore >= 0.72) {
          const curImg = (bestMatch.imageUrl && String(bestMatch.imageUrl).trim()) || '';
          const hasReal = curImg && !curImg.includes('unsplash.com') && !curImg.includes('placeholder.com') && !curImg.startsWith('/uploads/');
          const existingImgs = Array.isArray(bestMatch.images) ? bestMatch.images.filter((u) => u && !String(u).includes('unsplash.com')) : [];
          const nextImgs = [...new Set([rawUrl, ...existingImgs])].slice(0, 5);
          await Product.findByIdAndUpdate(bestMatch._id, {
            $set: { imageUrl: hasReal ? curImg : rawUrl, images: nextImgs }
          });
          autoApplied = true;
        }

        results.push({
          url: rawUrl,
          detectedName,
          detectedCompany: String(parsed.company || '').trim(),
          detectedPacking: String(parsed.packing || '').trim(),
          score: Math.round(bestScore * 100),
          matchedProduct: bestMatch ? { _id: bestMatch._id, name: bestMatch.name, sku: bestMatch.sku, packing: bestMatch.packing, company: bestMatch.company } : null,
          topCandidates: candidates.slice(0, 5),
          autoApplied
        });
      } catch (itemErr) {
        results.push({ url: rawUrl, error: itemErr.message, matchedProduct: null, score: 0 });
      }
    }

    return res.json({ success: true, results });
  } catch (err) {
    console.error('Cloudinary AI match error:', err);
    return res.status(500).json({ success: false, message: 'AI matching failed: ' + err.message });
  }
});

// @desc    Get single product by ID or SKU
// @route   GET /api/products/:id
// @access  Public
router.get('/:id', optionalProtect, async (req, res) => {
  try {
    const rawId = (req.params.id || '').trim();
    let product = null;

    if (rawId) {
      product = await Product.findOne({ slug: rawId.toLowerCase() }).lean();
    }

    if (!product && isValidObjectId(rawId)) {
      product = await Product.findById(rawId).lean();
    }

    // Fallback: look up by SKU or exact name
    if (!product && rawId) {
      product = await Product.findOne({
        $or: [
          { sku: rawId },
          { name: new RegExp(`^${escapeRegex(rawId)}$`, 'i') }
        ]
      }).lean();
    }

    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    const isAdminViewer = Boolean(req.user && (req.user.role === 'admin' || req.user.role === 'superadmin'));
    if (!isAdminViewer && product.verificationStatus === 'pending_review') {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    // Get related products (same category, excluding current product)
    const relatedRaw = await Product.find({
      category: product.category,
      _id: { $ne: product._id },
      isActive: { $ne: false },
    }).limit(4).lean();

    res.json({
      success: true,
      product: applyPtrVisibilityToProduct(sanitizeProduct(product), req.user),
      related: relatedRaw.map((r) => applyPtrVisibilityToProduct(sanitizeProduct(r), req.user)),
    });
  } catch (error) {
    console.error('Get product by ID error:', error);
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// @desc    Create a product
// @route   POST /api/products
// @access  Private/Admin
router.post('/', protect, adminOnly, checkPermission('canManageProducts'), async (req, res) => {
  try {
    const {
      name,
      brand,
      company,
      category,
      subCategory,
      sku,
      price,
      mrp,
      stockQuantity,
      inStock,
      packing,
      composition,
      form,
      manufacturer,
      imageUrl,
      images,
      description,
      featured,
      isOurProduct,
      isActive,
      qualitySpecs,
      gstRate,
      purchaseGst,
      salesGst,
      hsnCode,
      rackId,
      batchNumber,
      expiryDate,
      customFields,
      scheme,
    } = req.body;

    // Product creation - fields are flexible and optional as configured by Admin
    const normStr = (v) => String(v || '').trim().replace(/\s+/g, ' ');
    const finalName = normStr(name) || 'UNTITLED PRODUCT';
    let finalCompany = normStr(company) || 'Daxia Healthcare';
    let finalCategory = normStr(category) || 'Pharma Products';
    let finalForm = normStr(form) || 'Tablet';
    const finalSku = normStr(sku) || ('SKU-' + Date.now().toString().slice(-6));
    const finalPrice = !isNaN(parseFloat(price)) ? parseFloat(price) : 0;
    const finalMrp = !isNaN(parseFloat(mrp)) ? parseFloat(mrp) : finalPrice;
    const finalStock = !isNaN(parseInt(stockQuantity, 10)) ? parseInt(stockQuantity, 10) : 0;

    // Check duplicate product name (case-insensitive) - DUPLICATION PREVENTION (Indexed lean query)
    if (name && normStr(name) !== '') {
      const escapedName = normStr(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const existingName = await Product.findOne({ name: { $regex: new RegExp(`^${escapedName}$`, 'i') } }).select('_id').lean();
      if (existingName) {
        return res.status(400).json({ success: false, message: `Product "${normStr(name)}" already exists in catalog. Duplicates are not allowed.` });
      }
    }

    // Check unique SKU if provided (Indexed lean query)
    if (sku && normStr(sku) !== '') {
      const existingSku = await Product.findOne({ sku: normStr(sku) }).select('_id').lean();
      if (existingSku) {
        return res.status(400).json({ success: false, message: `A product with SKU "${normStr(sku)}" already exists` });
      }
    }

    // Canonicalize Category & Form against defaults and existing catalog values (prevent case duplicates)
    try {
      const defaultCats = ['Pharma Products', 'OTC Products', 'Injectables', 'Surgical & Medical Supplies', 'Diagnostics & Formulations', 'Ophthalmology & Dermatology', 'Cardiovascular & CNS'];
      const defaultForms = ['Tablet', 'Capsule', 'Injection', 'Syrup', 'Suspension', 'Drops', 'Cream', 'Ointment', 'Gel', 'Lotion', 'Soap', 'Spray', 'Powder', 'IV Fluid', 'Surgical & Device'];
      const [existingCats, existingForms] = await Promise.all([
        Product.distinct('category').catch(() => []),
        Product.distinct('form').catch(() => []),
      ]);
      const catMatch = [...defaultCats, ...(Array.isArray(existingCats) ? existingCats : [])]
        .map(normStr).find((c) => c && c.toLowerCase() === finalCategory.toLowerCase());
      if (catMatch) finalCategory = catMatch;

      const formMatch = [...defaultForms, ...(Array.isArray(existingForms) ? existingForms : [])]
        .map(normStr).find((f) => f && f.toLowerCase() === finalForm.toLowerCase());
      if (formMatch) finalForm = formMatch;
    } catch (_) {}

    // Auto-ensure Company exists in Company collection and snap to canonical casing
    try {
      const escapedComp = finalCompany.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const compExists = await Company.findOne({ name: { $regex: new RegExp(`^${escapedComp}$`, 'i') } }).select('_id name').lean();
      if (compExists && compExists.name) {
        finalCompany = normStr(compExists.name);
      } else {
        await Company.create({
          name: finalCompany,
          category: finalCategory,
          status: 'Published',
          isVerified: true
        });
      }
    } catch (cErr) {
      console.warn('Auto-create company info:', cErr.message);
    }

    // Prepare images array
    let imagesArr = Array.isArray(images) ? images.filter((img) => img && img.trim() !== '') : [];
    let mainImage = imageUrl || (imagesArr.length > 0 ? imagesArr[0] : '');
    if (mainImage && !imagesArr.includes(mainImage)) {
      imagesArr.unshift(mainImage);
    }

    const computedStock = Math.max(0, finalStock);
    const computedInStock = computedStock > 0 && inStock !== false;

    const resolvedManufacturer = (manufacturer && manufacturer.trim()) || (company && company.trim()) || 'Daxia Healthcare Pvt. Ltd.';
    if (isOurProduct === true && !isNiyanshManufacturer(resolvedManufacturer)) {
      return res.status(400).json({
        success: false,
        message: 'Only products manufactured by Niyansh Pharma can be added to Our Products.'
      });
    }

    const { patch: aiFieldsPatch, isPendingReview } = sanitizeValidatedAiProductFields(req.body, req.user, null);
    const resolvedSlug = await ensureUniqueSlug(Product, req.body.slug || finalName, null, finalSku);

    const product = new Product({
      name: finalName,
      slug: resolvedSlug,
      brand: (brand && brand.trim()) || finalName || 'Daxia Healthcare',
      company: finalCompany,
      category: finalCategory,
      subCategory: (subCategory && subCategory.trim()) || '',
      sku: finalSku,
      price: finalPrice,
      mrp: finalMrp,
      stockQuantity: computedStock,
      inStock: computedInStock,
      packing: (packing && packing.trim()) || '',
      composition: (composition && composition.trim()) || '',
      form: finalForm,
      manufacturer: (manufacturer && normStr(manufacturer).toLowerCase() === finalCompany.toLowerCase()) ? finalCompany : resolvedManufacturer,
      imageUrl: mainImage,
      images: imagesArr,
      description: (description && description.trim()) || '',
      featured: Boolean(featured),
      isOurProduct: isNiyanshManufacturer(resolvedManufacturer),
      isActive: isPendingReview ? false : (isActive !== undefined ? Boolean(isActive) : true),
      qualitySpecs: (qualitySpecs && qualitySpecs.trim()) || 'WHO-GMP Certified',
      gstRate: !isNaN(parseFloat(salesGst)) ? parseFloat(salesGst) : (!isNaN(parseFloat(gstRate)) ? parseFloat(gstRate) : 5),
      purchaseGst: !isNaN(parseFloat(purchaseGst)) ? parseFloat(purchaseGst) : 5,
      salesGst: !isNaN(parseFloat(salesGst)) ? parseFloat(salesGst) : (!isNaN(parseFloat(gstRate)) ? parseFloat(gstRate) : 5),
      hsnCode: (hsnCode && hsnCode.trim()) || '30049099',
      rackId: (rackId && rackId.trim()) || '',
      batchNumber: (batchNumber && batchNumber.trim()) || '',
      expiryDate: (expiryDate && expiryDate.trim()) || '',
      customFields: Array.isArray(customFields) ? customFields : [],
      scheme: (scheme && scheme.trim()) || '',
      ...aiFieldsPatch,
    });

    const createdProduct = await product.save();
    invalidateSitemapCache();
    if (createdProduct.isActive !== false && createdProduct.verificationStatus !== 'pending_review') {
      notifyIndexNow([`/products/${createdProduct.slug || createdProduct._id}`, '/products', '/sitemap.xml']);
    }

    logAuditEvent({
      req,
      action: 'CREATE',
      category: 'PRODUCT',
      targetId: String(createdProduct._id),
      targetName: createdProduct.name,
      details: `Created new product "${createdProduct.name}" (SKU: ${createdProduct.sku}, Company: ${createdProduct.company}, Wholesale: ₹${createdProduct.price}, Stock: ${createdProduct.stockQuantity})`
    });

    res.status(201).json({ success: true, product: createdProduct });
  } catch (error) {
    console.error('Create product error:', error);
    res.status(400).json({ success: false, message: error.message || 'Invalid product data' });
  }
});

// @desc    Update a product
// @route   PUT /api/products/:id
// @access  Private/Admin
router.put('/:id', protect, adminOnly, checkPermission('canManageProducts'), async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    // Flexible field update - allow optional fields as configured by Admin
    // Only check price/mrp/stock if valid numbers are passed, otherwise sanitize
    if (req.body.price !== undefined && req.body.price !== '') {
      req.body.price = parseFloat(req.body.price) || 0;
    }
    if (req.body.mrp !== undefined && req.body.mrp !== '') {
      req.body.mrp = parseFloat(req.body.mrp) || parseFloat(req.body.price) || 0;
    }
    if (req.body.stockQuantity !== undefined && req.body.stockQuantity !== '') {
      req.body.stockQuantity = parseInt(req.body.stockQuantity, 10) || 0;
    }

    // Check SKU collision if SKU changed (Indexed lean query)
    if (req.body.sku && req.body.sku.trim() !== '' && req.body.sku.trim() !== product.sku) {
      const existingSku = await Product.findOne({ sku: req.body.sku.trim(), _id: { $ne: product._id } }).select('_id').lean();
      if (existingSku) {
        return res.status(400).json({ success: false, message: `SKU "${req.body.sku.trim()}" is already assigned to another product` });
      }
    }

    // Check duplicate product name if changed (DUPLICATION PREVENTION - Indexed lean query)
    if (req.body.name && req.body.name.trim() !== '' && req.body.name.trim().toLowerCase() !== product.name.toLowerCase()) {
      const escapedName = req.body.name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const existingName = await Product.findOne({
        _id: { $ne: product._id },
        name: { $regex: new RegExp(`^${escapedName}$`, 'i') }
      }).select('_id').lean();
      if (existingName) {
        return res.status(400).json({ success: false, message: `Another product with name "${req.body.name.trim()}" already exists` });
      }
    }

    // Canonicalize Category, Form & Company on update to prevent case/whitespace duplicates
    const normUpd = (v) => String(v || '').trim().replace(/\s+/g, ' ');
    if (typeof req.body.category === 'string' && normUpd(req.body.category)) {
      const rawCat = normUpd(req.body.category);
      const defaultCats = ['Pharma Products', 'OTC Products', 'Injectables', 'Surgical & Medical Supplies', 'Diagnostics & Formulations', 'Ophthalmology & Dermatology', 'Cardiovascular & CNS'];
      const existingCats = await Product.distinct('category').catch(() => []);
      const match = [...defaultCats, ...(Array.isArray(existingCats) ? existingCats : [])]
        .map(normUpd).find((c) => c && c.toLowerCase() === rawCat.toLowerCase());
      req.body.category = match || rawCat;
    }
    if (typeof req.body.form === 'string' && normUpd(req.body.form)) {
      const rawForm = normUpd(req.body.form);
      const defaultForms = ['Tablet', 'Capsule', 'Injection', 'Syrup', 'Suspension', 'Drops', 'Cream', 'Ointment', 'Gel', 'Lotion', 'Soap', 'Spray', 'Powder', 'IV Fluid', 'Surgical & Device'];
      const existingForms = await Product.distinct('form').catch(() => []);
      const match = [...defaultForms, ...(Array.isArray(existingForms) ? existingForms : [])]
        .map(normUpd).find((f) => f && f.toLowerCase() === rawForm.toLowerCase());
      req.body.form = match || rawForm;
    }

    // Auto-ensure Company exists in Company collection and snap to canonical casing
    if (req.body.company && normUpd(req.body.company)) {
      const targetComp = normUpd(req.body.company);
      try {
        const escapedComp = targetComp.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const compExists = await Company.findOne({ name: { $regex: new RegExp(`^${escapedComp}$`, 'i') } }).select('_id name').lean();
        if (compExists && compExists.name) {
          req.body.company = normUpd(compExists.name);
          if (typeof req.body.manufacturer === 'string' && normUpd(req.body.manufacturer).toLowerCase() === targetComp.toLowerCase()) {
            req.body.manufacturer = req.body.company;
          }
        } else {
          req.body.company = targetComp;
          await Company.create({
            name: targetComp,
            category: (req.body.category && normUpd(req.body.category)) || 'Pharmaceutical Formulations',
            status: 'Published',
            isVerified: true
          });
        }
      } catch (cErr) {
        console.warn('Auto-create company info:', cErr.message);
      }
    }

    // Process images
    if (req.body.images && Array.isArray(req.body.images)) {
      const cleaned = [...new Set(req.body.images.map((img) => (img ? String(img).trim() : '')).filter(Boolean))];
      const mainImg = req.body.imageUrl ? String(req.body.imageUrl).trim() : '';
      if (mainImg && !cleaned.includes(mainImg)) {
        cleaned.unshift(mainImg);
      }
      req.body.images = cleaned.slice(0, 5);
      req.body.imageUrl = mainImg || req.body.images[0] || '';
    }

    if (req.body.stockQuantity !== undefined) {
      req.body.stockQuantity = Math.max(0, parseInt(req.body.stockQuantity, 10) || 0);
      if (req.body.stockQuantity <= 0) {
        req.body.inStock = false;
      } else if (req.body.inStock === undefined) {
        req.body.inStock = true;
      }
    }

    if (req.body.purchaseGst !== undefined && !isNaN(parseFloat(req.body.purchaseGst))) {
      req.body.purchaseGst = parseFloat(req.body.purchaseGst);
    }
    if (req.body.salesGst !== undefined && !isNaN(parseFloat(req.body.salesGst))) {
      req.body.salesGst = parseFloat(req.body.salesGst);
      req.body.gstRate = parseFloat(req.body.salesGst);
    } else if (req.body.gstRate !== undefined && !isNaN(parseFloat(req.body.gstRate))) {
      req.body.gstRate = parseFloat(req.body.gstRate);
      if (req.body.salesGst === undefined) req.body.salesGst = parseFloat(req.body.gstRate);
    }

    const effectiveManufacturer = req.body.manufacturer !== undefined ? req.body.manufacturer : product.manufacturer;
    const isNiyanshMfg = isNiyanshManufacturer(effectiveManufacturer);
    if (req.body.isOurProduct === true && !isNiyanshMfg) {
      return res.status(400).json({
        success: false,
        message: 'Only products manufactured by Niyansh Pharma can be added to Our Products.'
      });
    }
    req.body.isOurProduct = isNiyanshMfg;

    const { patch: aiFieldsPatch, isPendingReview } = sanitizeValidatedAiProductFields(req.body, req.user, product);
    if (isPendingReview && req.body.isActive === true && !req.body.aiVerification) {
      return res.status(400).json({
        success: false,
        message: 'Please review and approve the AI-generated medical details in the product editor before publishing live.',
      });
    }

    const nextName = req.body.name !== undefined ? String(req.body.name).trim() : product.name;
    const requestedSlug = req.body.slug !== undefined ? String(req.body.slug).trim() : '';
    let resolvedSlug = product.slug;
    if (requestedSlug) {
      resolvedSlug = await ensureUniqueSlug(Product, requestedSlug, product._id, product.sku);
    } else if (!product.slug || (req.body.name !== undefined && nextName.toLowerCase() !== String(product.name || '').toLowerCase())) {
      resolvedSlug = await ensureUniqueSlug(Product, nextName, product._id, product.sku);
    }

    Object.assign(product, req.body, aiFieldsPatch, { slug: resolvedSlug });
    const updatedProduct = await product.save();
    invalidateSitemapCache();
    if (updatedProduct.isActive !== false && updatedProduct.verificationStatus !== 'pending_review') {
      notifyIndexNow([`/products/${updatedProduct.slug || updatedProduct._id}`, '/products', '/sitemap.xml']);
    }

    logAuditEvent({
      req,
      action: 'UPDATE',
      category: 'PRODUCT',
      targetId: String(updatedProduct._id),
      targetName: updatedProduct.name,
      details: `Updated product "${updatedProduct.name}" (SKU: ${updatedProduct.sku}, Wholesale: ₹${updatedProduct.price}, MRP: ₹${updatedProduct.mrp}, Stock: ${updatedProduct.stockQuantity})`
    });

    res.json({ success: true, product: updatedProduct });
  } catch (error) {
    console.error('Update product error:', error);
    res.status(400).json({ success: false, message: error.message || 'Invalid product update data' });
  }
});

// @desc    Delete a product and cleanup uploaded files
// @route   DELETE /api/products/:id
// @access  Private/Admin
router.delete('/:id', protect, adminOnly, checkPermission('canDeleteProducts'), async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    // Safely cleanup uploaded files belonging exclusively to this product
    const allImages = [...new Set([product.imageUrl, ...(product.images || [])])].filter(
      (img) => img && img.startsWith('/uploads/')
    );

    for (const imgPath of allImages) {
      const filename = path.basename(imgPath);
      const fullPath = path.join(uploadDir, filename);

      // Verify no other product uses this exact file before unlinking
      const sharedCount = await Product.countDocuments({
        _id: { $ne: product._id },
        $or: [{ imageUrl: imgPath }, { images: imgPath }],
      });

      if (sharedCount === 0 && fs.existsSync(fullPath)) {
        try {
          fs.unlinkSync(fullPath);
        } catch (unlinkErr) {
          console.warn('Could not remove file:', fullPath, unlinkErr.message);
        }
      }
    }

    await Product.deleteOne({ _id: req.params.id });
    invalidateSitemapCache();
    notifyIndexNow([`/products/${product.slug || product._id}`, '/products', '/sitemap.xml']);

    logAuditEvent({
      req,
      action: 'DELETE',
      category: 'PRODUCT',
      targetId: String(product._id),
      targetName: product.name,
      details: `Permanently deleted product "${product.name}" (SKU: ${product.sku || 'N/A'}, Company: ${product.company || 'N/A'})`
    });

    res.json({ success: true, message: 'Product removed successfully' });
  } catch (error) {
    console.error('Delete product error:', error);
    res.status(500).json({ success: false, message: 'Server error deleting product', error: error.message });
  }
});

// @desc    High-performance Bulk import products via spreadsheet with MongoDB bulkWrite
// @route   POST /api/products/bulk
// @access  Private/Admin
router.post('/bulk', protect, adminOnly, checkPermission('canBulkImport'), async (req, res) => {
  try {
    const { products, skipDuplicates = true } = req.body;
    if (!Array.isArray(products) || products.length === 0) {
      return res.status(400).json({ success: false, message: 'Please provide an array of products to import' });
    }

    let successCount = 0;
    let skippedCount = 0;
    let errorCount = 0;
    const errors = [];
    const seenNamesInBatch = new Set();
    const seenSkusInBatch = new Set();

    // 1. Separate valid rows and collect identifiers
    const validRows = [];
    for (let i = 0; i < products.length; i++) {
      const p = products[i];
      if (!p || !p.name || p.name.trim() === '') {
        errorCount++;
        errors.push({ row: i + 1, error: 'Product name is required' });
        continue;
      }
      validRows.push({ ...p, _rowIdx: i + 1 });
    }

    // 2. In-batch duplicate detection (O(1) memory lookup)
    const candidates = [];
    for (const p of validRows) {
      const trimmedName = p.name.trim();
      const normalizedName = trimmedName.toLowerCase();
      const sku = p.sku && p.sku.trim() ? p.sku.trim() : `NP-${Date.now().toString().slice(-6)}-${p._rowIdx}`;
      const normalizedSku = sku.toLowerCase();
      const packingStr = (p.packing || '').trim().toLowerCase();
      const batchComboKey = `${normalizedName}___${packingStr}`;

      if (seenNamesInBatch.has(batchComboKey) || seenSkusInBatch.has(normalizedSku)) {
        if (skipDuplicates) {
          skippedCount++;
          continue;
        }
      }

      seenNamesInBatch.add(batchComboKey);
      seenSkusInBatch.add(normalizedSku);
      candidates.push({
        ...p,
        _trimmedName: trimmedName,
        _normalizedName: normalizedName,
        _sku: sku,
        _normalizedSku: normalizedSku,
        _packingStr: packingStr,
        _batchComboKey: batchComboKey
      });
    }

    // 3. Ultra-fast single-query check against existing MongoDB collection
    let existingComboKeys = new Set();
    let existingSkus = new Set();
    if (skipDuplicates && candidates.length > 0) {
      const skusToQuery = candidates.map(c => c._sku).filter(Boolean);
      const namesToQuery = [...new Set(candidates.map(c => c._trimmedName))];

      const existingInDb = await Product.find({
        $or: [
          { sku: { $in: skusToQuery } },
          { name: { $in: namesToQuery } }
        ]
      }, { sku: 1, name: 1, packing: 1 }).lean();

      existingComboKeys = new Set(existingInDb.map(p => `${(p.name || '').trim().toLowerCase()}___${(p.packing || '').trim().toLowerCase()}`));
      existingSkus = new Set(existingInDb.map(p => (p.sku || '').trim().toLowerCase()));
    }

    // 4. Batch ensure unique companies exist using bulkWrite
    const uniqueCompanies = [...new Set(candidates.map(p => (p.company && p.company.trim()) || 'Daxia Healthcare'))];
    if (uniqueCompanies.length > 0) {
      try {
        const compOps = uniqueCompanies.map(compName => {
          const initials = compName.replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase() || 'PH';
          return {
            updateOne: {
              filter: { name: { $regex: new RegExp(`^${compName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') } },
              update: {
                $setOnInsert: {
                  name: compName,
                  category: 'Pharmaceutical Formulations',
                  location: 'Gujarat, India',
                  isPartner: true,
                  isPublished: true,
                  logoUrl: `https://ui-avatars.com/api/?name=${encodeURIComponent(initials)}&background=0c3d6c&color=ffffff&bold=true&size=128`,
                  description: `Authorized pharmaceutical manufacturer for ${compName} formulations.`
                }
              },
              upsert: true
            }
          };
        });
        await Company.bulkWrite(compOps, { ordered: false });
      } catch (cErr) {
        console.warn('Auto-create company info in bulk import notice:', cErr.message);
      }
    }

    // Helper to sanitize dirty spreadsheet strings (e.g. 'NULL', 'undefined', '#N/A')
    const cleanField = (val, fallback = '') => {
      if (val === undefined || val === null) return fallback;
      const s = String(val).trim();
      const lower = s.toLowerCase();
      if (lower === 'null' || lower === 'undefined' || lower === 'none' || lower === '#n/a' || lower === 'nil' || lower === '') {
        return fallback;
      }
      return s;
    };

    // 5. Construct high-speed Product bulkWrite operations
    const bulkOps = [];
    for (const p of candidates) {
      if (skipDuplicates) {
        if (existingComboKeys.has(p._batchComboKey) || existingSkus.has(p._normalizedSku)) {
          skippedCount++;
          continue;
        }
      }

      const assignedCompany = cleanField(p.company, 'Daxia Healthcare');
      const assignedCategory = cleanField(p.category, 'Pharma Products');
      const images = Array.isArray(p.images) ? p.images : p.imageUrl ? [p.imageUrl] : [];
      const mainImage = p.imageUrl || (images.length > 0 ? images[0] : '');
      const salesGstVal = !isNaN(parseFloat(p.salesGst)) ? parseFloat(p.salesGst) : (!isNaN(parseFloat(p.gstRate)) ? parseFloat(p.gstRate) : 5);
      const purchaseGstVal = !isNaN(parseFloat(p.purchaseGst)) ? parseFloat(p.purchaseGst) : 5;

      const parsedPrice = parseFloat(p.price) || 0;
      const parsedMrp = parseFloat(p.mrp) || 0;
      const resolvedPtr = parsedPrice > 0 ? Math.round(parsedPrice * 100) / 100 : 0;

      const rawProductName = cleanField(p._trimmedName, 'Generic Formulation');
      const rawSkuVal = cleanField(p._sku, `NP-${Date.now().toString().slice(-6)}`);
      const bulkSlugBase = generateSlug(p.slug || rawProductName) || 'product';
      const bulkSlug = `${bulkSlugBase}-${generateSlug(rawSkuVal) || p._rowIdx}`;

      const productData = {
        name: rawProductName,
        slug: bulkSlug,
        brand: cleanField(p.brand, cleanField(p._trimmedName, 'Generic Formulation')),
        company: assignedCompany,
        category: assignedCategory,
        subCategory: cleanField(p.subCategory, ''),
        sku: cleanField(p._sku, `NP-${Date.now().toString().slice(-6)}`),
        price: resolvedPtr,
        mrp: parsedMrp,
        stockQuantity: parseInt(p.stockQuantity, 10) || 100,
        inStock: p.inStock !== undefined ? Boolean(p.inStock) : true,
        packing: cleanField(p.packing, '10 x 10 Tablets'),
        composition: cleanField(p.composition, ''),
        form: cleanField(p.form, 'Tablet'),
        manufacturer: cleanField(p.manufacturer, assignedCompany),
        rackId: cleanField(p.rackId, ''),
        batchNumber: cleanField(p.batchNumber || p.batchNo, ''),
        hsnCode: cleanField(p.hsnCode, '30049099'),
        expiryDate: cleanField(p.expiryDate, ''),
        salesGst: salesGstVal,
        purchaseGst: purchaseGstVal,
        gstRate: salesGstVal,
        scheme: cleanField(p.scheme, ''),
        qualitySpecs: cleanField(p.qualitySpecs, 'WHO-GMP Certified'),
        unitsPerBox: parseInt(p.unitsPerBox, 10) || 10,
        minReorderQty: parseInt(p.minReorderQty, 10) || 1,
        imageUrl: mainImage,
        images: images,
        description: cleanField(p.description, `${p._trimmedName} pharmaceutical formulation by ${assignedCompany}.`),
        customFields: Array.isArray(p.customFields) ? p.customFields : [],
        featured: Boolean(p.featured),
        isOurProduct: isNiyanshManufacturer(cleanField(p.manufacturer, assignedCompany)),
        isActive: p.isActive !== undefined ? Boolean(p.isActive) : true
      };

      bulkOps.push({
        updateOne: {
          filter: { sku: p._sku },
          update: { $set: productData },
          upsert: true
        }
      });
    }

    if (bulkOps.length > 0) {
      const bulkRes = await Product.bulkWrite(bulkOps, { ordered: false });
      successCount = (bulkRes.upsertedCount || 0) + (bulkRes.modifiedCount || 0) + (bulkRes.matchedCount || 0);
      invalidateSitemapCache();
      notifyIndexNow(['/products', '/sitemap.xml']);
    }

    logAuditEvent({
      req,
      action: 'BULK_IMPORT',
      category: 'PRODUCT',
      details: `Bulk imported ${successCount} products via spreadsheet (${skippedCount} duplicates skipped, ${errorCount} errors)`
    });

    res.json({
      success: true,
      message: `Bulk import completed: ${successCount} products imported, ${skippedCount} duplicates skipped.`,
      successCount,
      skippedCount,
      errorCount,
      errors: errors.slice(0, 10),
    });
  } catch (error) {
    console.error('Bulk import error:', error);
    res.status(500).json({ success: false, message: 'Server error during bulk import', error: error.message });
  }
});

// @desc    Safe Name-wise / SKU-wise MRP-only bulk update (never overwrites with 0, never creates duplicates)
// @route   POST /api/products/bulk-mrp
// @access  Private / Admin with canBulkImport
router.post('/bulk-mrp', protect, adminOnly, checkPermission('canBulkImport'), async (req, res) => {
  try {
    const { items, dryRun = false } = req.body || {};
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: 'Please provide an array of items with name/sku and mrp.' });
    }

    const normalizeName = (str) => String(str || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const existingProducts = await Product.find({}, '_id name sku mrp').lean();

    const bySku = new Map();
    const byExactName = new Map();
    const byNormName = new Map();

    for (const p of existingProducts) {
      if (p.sku) {
        const k = String(p.sku).trim().toLowerCase();
        if (k && !bySku.has(k)) bySku.set(k, p);
      }
      if (p.name) {
        const exact = String(p.name).trim().toLowerCase();
        if (exact) {
          if (!byExactName.has(exact)) byExactName.set(exact, []);
          byExactName.get(exact).push(p);
        }
        const norm = normalizeName(p.name);
        if (norm) {
          if (!byNormName.has(norm)) byNormName.set(norm, []);
          byNormName.get(norm).push(p);
        }
      }
    }

    let validMrpRows = 0;
    let skippedZeroOrEmptyRows = 0;
    let unmatchedRows = 0;

    // Group target MRPs by live product _id (take highest valid MRP across batches)
    const targetById = new Map();

    for (const item of items) {
      const parsedMrp = parseFloat(item?.mrp);
      if (!Number.isFinite(parsedMrp) || parsedMrp <= 0) {
        skippedZeroOrEmptyRows++;
        continue;
      }
      validMrpRows++;

      const rawSku = String(item?.sku || '').trim().toLowerCase();
      const rawName = String(item?.name || '').trim();
      const exactKey = rawName.toLowerCase();
      const normKey = normalizeName(rawName);

      let matchedList = [];
      const skuMatch = rawSku ? bySku.get(rawSku) : null;
      if (skuMatch) {
        matchedList = [skuMatch];
      } else if (exactKey && byExactName.has(exactKey)) {
        matchedList = byExactName.get(exactKey);
      } else if (normKey && byNormName.has(normKey)) {
        matchedList = byNormName.get(normKey);
      }

      if (matchedList.length === 0) {
        unmatchedRows++;
        continue;
      }

      const roundedMrp = Math.round(parsedMrp * 100) / 100;
      for (const liveProd of matchedList) {
        const idStr = String(liveProd._id);
        const existingEntry = targetById.get(idStr);
        if (!existingEntry || roundedMrp > existingEntry.newMrp) {
          targetById.set(idStr, {
            _id: liveProd._id,
            sku: liveProd.sku || '',
            name: liveProd.name || '',
            oldMrp: Number(liveProd.mrp) || 0,
            newMrp: roundedMrp,
          });
        }
      }
    }

    const updates = [];
    let alreadySameCount = 0;
    for (const entry of targetById.values()) {
      if (entry.oldMrp > 0 && Math.abs(entry.oldMrp - entry.newMrp) <= 0.05) {
        alreadySameCount++;
      } else {
        updates.push(entry);
      }
    }

    if (!dryRun && updates.length > 0) {
      const CHUNK_SIZE = 500;
      for (let i = 0; i < updates.length; i += CHUNK_SIZE) {
        const chunk = updates.slice(i, i + CHUNK_SIZE);
        const bulkOps = chunk.map((u) => ({
          updateOne: {
            filter: { _id: u._id },
            update: { $set: { mrp: u.newMrp } },
          },
        }));
        await Product.bulkWrite(bulkOps, { ordered: false });
      }
      invalidateSitemapCache();
      logAuditEvent({
        req,
        action: 'BULK_MRP_UPDATE',
        category: 'PRODUCT',
        details: `Name-wise MRP update: ${updates.length} products updated (${alreadySameCount} unchanged, ${skippedZeroOrEmptyRows} zero/empty rows skipped)`,
      });
    }

    res.json({
      success: true,
      dryRun: Boolean(dryRun),
      totalRows: items.length,
      validMrpRows,
      skippedZeroOrEmptyRows,
      unmatchedRows,
      matchedProductsCount: targetById.size,
      alreadySameCount,
      updatedCount: updates.length,
      sampleChanges: updates.slice(0, 25),
    });
  } catch (error) {
    console.error('Bulk MRP update error:', error);
    res.status(500).json({ success: false, message: 'Server error during bulk MRP update', error: error.message });
  }
});

module.exports = router;
