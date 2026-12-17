const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const cloudinary = require('../config/cloudinary');
const SiteSetting = require('../models/SiteSetting');
const { protect, adminOnly, superAdminOnly } = require('../middleware/authMiddleware');
const { logAuditEvent } = require('../utils/auditLogger');
const {
  getMaintenanceState,
  setMaintenanceState,
  updateHistoryEmailStats,
  broadcastMaintenanceEmails,
} = require('../utils/maintenanceManager');
const {
  getResolvedEmailConfig,
  invalidateEmailConfigCache,
  getEmailDiagnostics,
  dispatchEmail,
} = require('../utils/emailService');

const SETTINGS_FILE = path.join(__dirname, '../data/siteSettings.json');

const DEFAULT_CONTACT_SETTINGS = {
  hubAddress: 'Block no. 52B, Panchayat Nagar-3, Ram Park Main Road, University Rd, Rajkot, Gujarat - 360005.',
  primaryPhone: '+91 99099 23130',
  secondaryPhone: '+91 93165 66894',
  email: 'info@niyanshpharma.com',
  workingHours: '9:00 AM – 9:00 PM',
  workingDays: 'Monday – Saturday',
  sundayStatus: 'Sunday: Holiday',
  lunchBreak: '2:00 PM – 4:00 PM',
  mapEmbedUrl: 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3691.4650393043817!2d70.76194731589283!3d22.287219093721385!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3959cb33b44fc73f%3A0x3c79432bfa8b8b1d!2sNiyansh%20pharma!5e0!3m2!1sen!2sin!4v1700000000000!5m2!1sen!2sin'
};

const DEFAULT_PAYMENT_SETTINGS = {
  merchantUpiId: '9909923130@kotak',
  accountNumber: '924020012345678',
  ifscCode: 'UTIB0000123',
  accountName: 'NIYANSH PHARMA',
  bankName: 'Kotak Mahindra Bank (UPI) / Wholesale Account',
  paymentNotes: 'Please mention your Chemist / Pharmacy Name & Order ID in UPI or NEFT transaction remarks.'
};

const DEFAULT_HERO_SLIDES = [
  {
    id: 'default-slide-1',
    image: '/banners/hero-banner-2-wide.jpg',
    badge: 'WHO-GMP CERTIFIED SUPPLY',
    title: 'Genuine Formulations & Critical Care',
    subtitle: 'Direct wholesale distribution across Rajkot & Gujarat with verified batch compliance.',
    ctaText: 'Browse Catalog',
    ctaLink: '/products',
    fitMode: 'cover',
    enabled: true
  },
  {
    id: 'default-slide-2',
    image: '/banners/hero-banner-3-wide.jpg',
    badge: 'HIGH-MARGIN B2B SCHEMES',
    title: '10+1 & 15+2 Chemist Bonus Deals',
    subtitle: 'Order fast at direct PTR rates with same-day cold-chain dispatch.',
    ctaText: 'Open Quick Order',
    ctaLink: '/quick-order',
    fitMode: 'cover',
    enabled: true
  }
];

const DEFAULT_BANNER_SETTINGS = {
  homeHeroImage: 'https://images.unsplash.com/photo-1576086213369-97a306d36557?auto=format&fit=crop&w=1600&q=80',
  aboutHeroImage: 'https://images.unsplash.com/photo-1587854692152-cbe660dbde88?auto=format&fit=crop&w=1600&q=80',
  quickOrderBannerImage: '',
  heroSlides: DEFAULT_HERO_SLIDES
};

const BANNERS_UPLOAD_DIR = path.join(__dirname, '../uploads/banners');

const uploadBannerBufferToCloudinary = (buffer, publicId) => {
  return new Promise((resolve, reject) => {
    const cfg = typeof cloudinary.config === 'function' ? cloudinary.config() : {};
    if (!cfg?.cloud_name || !cfg?.api_key || !cfg?.api_secret || !cloudinary?.uploader?.upload_stream) {
      return reject(new Error('Cloudinary not configured'));
    }
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('Cloudinary banner upload timed out'));
      }
    }, 15000);

    const stream = cloudinary.uploader.upload_stream(
      {
        folder: 'niyansh_pharma/banners',
        public_id: publicId,
        overwrite: false,
        resource_type: 'image',
        transformation: [{ quality: 'auto:good', fetch_format: 'auto' }]
      },
      (error, result) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (error) return reject(error);
        if (!result?.secure_url) return reject(new Error('No secure_url from Cloudinary'));
        resolve(result.secure_url);
      }
    );
    stream.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });
    stream.end(buffer);
  });
};

/**
 * Uploads inline base64 data:image URIs to Cloudinary (permanent cloud URL so redeploys
 * never wipe hero banners), with local uploads/banners fallback if Cloudinary is unavailable.
 */
const persistBase64BannerImage = async (value, prefix = 'slide') => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  const match = trimmed.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) return trimmed;

  try {
    const rawExt = match[1].toLowerCase().replace('jpeg', 'jpg').replace('svg+xml', 'svg');
    const ext = ['jpg', 'png', 'webp', 'gif', 'avif', 'svg'].includes(rawExt) ? rawExt : 'png';
    const base64Data = match[2].replace(/\s+/g, '');
    const buffer = Buffer.from(base64Data, 'base64');
    if (!buffer.length) return trimmed;

    const hash = crypto.createHash('sha256').update(buffer).digest('hex').slice(0, 12);
    const safePrefix = String(prefix || 'slide').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'slide';

    try {
      const cloudUrl = await uploadBannerBufferToCloudinary(buffer, `${safePrefix}-${hash}`);
      if (cloudUrl) return cloudUrl;
    } catch (cloudErr) {
      console.warn('Cloudinary banner upload warning (keeping persistent base64 in DB):', cloudErr.message);
    }

    // Never write to ephemeral local disk (/api/uploads/banners) because cloud redeploys wipe it;
    // keep the data:image/... URI so it persists in MySQL SiteSetting across all restarts/deploys.
    return trimmed;
  } catch (err) {
    console.warn('Failed to extract base64 banner image:', err.message);
    return trimmed;
  }
};

const sanitizeHeroSlides = async (slides) => {
  if (!Array.isArray(slides)) return DEFAULT_HERO_SLIDES;
  const filtered = slides
    .filter((s) => s && typeof s === 'object' && typeof s.image === 'string' && s.image.trim().length > 0)
    .slice(0, 20);
  return Promise.all(
    filtered.map(async (s, idx) => {
      const slideId = String(s.id || `slide-${Date.now()}-${idx}`);
      return {
        id: slideId,
        image: await persistBase64BannerImage(s.image.trim(), `hero-${idx}`),
        badge: typeof s.badge === 'string' ? s.badge.trim().slice(0, 80) : '',
        title: typeof s.title === 'string' ? s.title.trim().slice(0, 140) : '',
        subtitle: typeof s.subtitle === 'string' ? s.subtitle.trim().slice(0, 280) : '',
        productName: typeof s.productName === 'string' ? s.productName.trim().slice(0, 100) : '',
        composition: typeof s.composition === 'string' ? s.composition.trim().slice(0, 180) : '',
        mrpLabel: typeof s.mrpLabel === 'string' ? s.mrpLabel.trim().slice(0, 60) : '',
        schemeTag: typeof s.schemeTag === 'string' ? s.schemeTag.trim().slice(0, 60) : '',
        highlights: Array.isArray(s.highlights)
          ? s.highlights.map((h) => String(h || '').trim().slice(0, 55)).filter(Boolean).slice(0, 4)
          : [],
        linkedProductId: typeof s.linkedProductId === 'string' ? s.linkedProductId.trim().slice(0, 64) : '',
        linkedProductName: typeof s.linkedProductName === 'string' ? s.linkedProductName.trim().slice(0, 140) : '',
        aiExtracted: Boolean(s.aiExtracted),
        ctaText: typeof s.ctaText === 'string' ? s.ctaText.trim().slice(0, 50) : '',
        ctaLink: typeof s.ctaLink === 'string' && s.ctaLink.trim() ? s.ctaLink.trim().slice(0, 200) : '/products',
        fitMode: ['cover', 'fit', 'smart16x9'].includes(s.fitMode) ? s.fitMode : 'fit',
        enabled: s.enabled !== false
      };
    })
  );
};

const DEFAULT_NEW_LAUNCH_SETTINGS = {
  enabled: true,
  badgeText: 'NEW LAUNCH SPOTLIGHT • RAJKOT DEPOT',
  heading: 'Advanced Cardiovascular Formulation',
  productName: 'NAP STAR A75',
  formula: 'Aspirin Gastro-resistant & Atorvastatin Capsules I.P.',
  description: 'Dual-action cardiovascular protection combining anti-platelet therapy with potent lipid regulation for cardiac defense and secondary stroke prevention.',
  image: '/banners/hero-banner-2.jpg',
  mrp: 60,
  scheme: '10 + 1 FREE',
  depotText: 'LIVE IN RAJKOT',
  dispatchText: 'Same-Day Dispatch',
  phone: '+919909923130'
};

const DEFAULT_BRANDS = [
  'Abbott', 'Alkem', 'Biochem', 'Cipla', 'Dr. Morepen', 'Daxia',
  'Glenmark', 'Intas', 'Mankind', 'Sun Pharma', 'Torrent', 'Zydus Cadila',
  'Lupin', 'Aristo', 'Macleods', 'Ipca'
];

const DEFAULT_CATEGORY_SECTION = {
  enabled: true,
  title: 'Shop By Category',
  subtitle: 'We distribute a comprehensive portfolio of pharmaceutical and clinical supplies.',
  buttonText: 'Explore Category'
};

const DEFAULT_CATEGORIES = [
  {
    id: 'cat-pharma-products',
    title: 'Pharma Products',
    desc: 'Extensive range of generic and branded prescription drugs and formulations.',
    image: '/pharma-products.jpg',
    link: '/products?category=Pharma Products',
    buttonText: '',
    enabled: true
  },
  {
    id: 'cat-injectables',
    title: 'Injectables & Critical Care',
    desc: 'Critical care and emergency hospital injectables in sterile ampoules.',
    image: '/injectables.jpg',
    link: '/products?category=Injectables',
    buttonText: '',
    enabled: true
  },
  {
    id: 'cat-otc-products',
    title: 'OTC Products',
    desc: 'Over-the-counter wellness essentials, supplements, and vitamins.',
    image: '/otc-products.jpg',
    link: '/products?category=OTC Products',
    buttonText: '',
    enabled: true
  },
  {
    id: 'cat-surgical-supplies',
    title: 'Surgical & Medical Supplies',
    desc: 'Clinical disposables, diagnostic kits, and medical surgical equipment.',
    image: '/surgical-supplies.jpg',
    link: '/products?category=Surgical %26 Medical Supplies',
    buttonText: '',
    enabled: true
  }
];

const sanitizeCategorySection = (raw = {}) => {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    enabled: src.enabled !== false,
    title: typeof src.title === 'string' && src.title.trim() ? src.title.trim().slice(0, 100) : DEFAULT_CATEGORY_SECTION.title,
    subtitle: typeof src.subtitle === 'string' ? src.subtitle.trim().slice(0, 240) : DEFAULT_CATEGORY_SECTION.subtitle,
    buttonText: typeof src.buttonText === 'string' && src.buttonText.trim() ? src.buttonText.trim().slice(0, 40) : DEFAULT_CATEGORY_SECTION.buttonText
  };
};

const normalizeCategoryLink = (rawLink) => {
  const trimmed = typeof rawLink === 'string' ? rawLink.trim().slice(0, 260) : '';
  if (!trimmed) return '/products';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
};

const sanitizeCategories = (categories) => {
  if (!Array.isArray(categories)) return DEFAULT_CATEGORIES;
  return categories
    .filter((c) => c && typeof c === 'object' && typeof c.title === 'string' && c.title.trim().length > 0)
    .slice(0, 24)
    .map((c, idx) => ({
      id: String(c.id || `cat-${Date.now()}-${idx}`),
      title: c.title.trim().slice(0, 90),
      desc: typeof c.desc === 'string' ? c.desc.trim().slice(0, 240) : '',
      image: typeof c.image === 'string' && c.image.trim() ? c.image.trim() : '/pharma-products.jpg',
      link: normalizeCategoryLink(c.link),
      buttonText: typeof c.buttonText === 'string' ? c.buttonText.trim().slice(0, 40) : '',
      enabled: c.enabled !== false
    }));
};

// Helper: Read local fallback settings
const readLocalSettings = () => {
  try {
    if (fs.existsSync(SETTINGS_FILE)) {
      const raw = fs.readFileSync(SETTINGS_FILE, 'utf8');
      return JSON.parse(raw);
    }
  } catch (err) {
    console.warn('Error reading local siteSettings.json:', err.message);
  }
  return {
    contact: DEFAULT_CONTACT_SETTINGS,
    payment: DEFAULT_PAYMENT_SETTINGS,
    banners: DEFAULT_BANNER_SETTINGS,
    brands: DEFAULT_BRANDS,
    categories: DEFAULT_CATEGORIES
  };
};

// Helper: Write local fallback settings
const writeLocalSettings = (data) => {
  try {
    const dir = path.dirname(SETTINGS_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(data, null, 2), 'utf8');
  } catch (err) {
    console.warn('Error saving local siteSettings.json:', err.message);
  }
};

// ==========================================
// 1. CONTACT SETTINGS
// ==========================================
router.get('/contact', async (req, res) => {
  try {
    const setting = await SiteSetting.findOne({ key: 'contact' });
    if (setting && setting.value) {
      return res.json({ success: true, contact: { ...DEFAULT_CONTACT_SETTINGS, ...setting.value } });
    }
    const local = readLocalSettings();
    return res.json({ success: true, contact: { ...DEFAULT_CONTACT_SETTINGS, ...(local?.contact || {}) } });
  } catch (err) {
    console.warn('DB error fetching contact settings, using fallback:', err.message);
    const local = readLocalSettings();
    return res.json({ success: true, contact: { ...DEFAULT_CONTACT_SETTINGS, ...(local?.contact || {}) } });
  }
});

router.put('/contact', protect, adminOnly, async (req, res) => {
  try {
    const payload = req.body;
    if (!payload || typeof payload !== 'object') {
      return res.status(400).json({ success: false, message: 'Invalid payload' });
    }

    const updatedContact = {
      hubAddress: payload.hubAddress || DEFAULT_CONTACT_SETTINGS.hubAddress,
      primaryPhone: payload.primaryPhone || DEFAULT_CONTACT_SETTINGS.primaryPhone,
      secondaryPhone: payload.secondaryPhone || DEFAULT_CONTACT_SETTINGS.secondaryPhone,
      email: payload.email || DEFAULT_CONTACT_SETTINGS.email,
      workingHours: payload.workingHours || DEFAULT_CONTACT_SETTINGS.workingHours,
      workingDays: payload.workingDays || DEFAULT_CONTACT_SETTINGS.workingDays,
      sundayStatus: payload.sundayStatus || DEFAULT_CONTACT_SETTINGS.sundayStatus,
      lunchBreak: payload.lunchBreak || DEFAULT_CONTACT_SETTINGS.lunchBreak,
      mapEmbedUrl: payload.mapEmbedUrl || DEFAULT_CONTACT_SETTINGS.mapEmbedUrl
    };

    try {
      await SiteSetting.findOneAndUpdate(
        { key: 'contact' },
        { value: updatedContact },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
    } catch (dbErr) {
      console.warn('Could not save contact to MongoDB, saving locally:', dbErr.message);
    }

    const currentLocal = readLocalSettings();
    currentLocal.contact = updatedContact;
    writeLocalSettings(currentLocal);

    return res.json({ success: true, message: 'Contact details updated successfully', contact: updatedContact });
  } catch (err) {
    console.error('Error updating contact settings:', err);
    return res.status(500).json({ success: false, message: 'Failed to update contact settings' });
  }
});

// ==========================================
// 2. PAYMENT & BANKING SETTINGS
// ==========================================
router.get('/payment', async (req, res) => {
  try {
    const setting = await SiteSetting.findOne({ key: 'payment' });
    if (setting && setting.value) {
      return res.json({ success: true, payment: { ...DEFAULT_PAYMENT_SETTINGS, ...setting.value } });
    }
    const local = readLocalSettings();
    return res.json({ success: true, payment: { ...DEFAULT_PAYMENT_SETTINGS, ...(local?.payment || {}) } });
  } catch (err) {
    console.warn('DB error fetching payment settings, using fallback:', err.message);
    const local = readLocalSettings();
    return res.json({ success: true, payment: { ...DEFAULT_PAYMENT_SETTINGS, ...(local?.payment || {}) } });
  }
});

router.put('/payment', protect, adminOnly, async (req, res) => {
  try {
    const payload = req.body;
    if (!payload || typeof payload !== 'object') {
      return res.status(400).json({ success: false, message: 'Invalid payload' });
    }

    const updatedPayment = {
      merchantUpiId: payload.merchantUpiId || DEFAULT_PAYMENT_SETTINGS.merchantUpiId,
      accountNumber: payload.accountNumber || DEFAULT_PAYMENT_SETTINGS.accountNumber,
      ifscCode: payload.ifscCode || DEFAULT_PAYMENT_SETTINGS.ifscCode,
      accountName: payload.accountName || DEFAULT_PAYMENT_SETTINGS.accountName,
      bankName: payload.bankName || DEFAULT_PAYMENT_SETTINGS.bankName,
      paymentNotes: payload.paymentNotes || DEFAULT_PAYMENT_SETTINGS.paymentNotes
    };

    try {
      await SiteSetting.findOneAndUpdate(
        { key: 'payment' },
        { value: updatedPayment },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
    } catch (dbErr) {
      console.warn('Could not save payment to MongoDB, saving locally:', dbErr.message);
    }

    const currentLocal = readLocalSettings();
    currentLocal.payment = updatedPayment;
    writeLocalSettings(currentLocal);

    return res.json({ success: true, message: 'Payment settings updated successfully', payment: updatedPayment });
  } catch (err) {
    console.error('Error updating payment settings:', err);
    return res.status(500).json({ success: false, message: 'Failed to update payment settings' });
  }
});

// ==========================================
// 3. BANNER & MEDIA ASSETS SETTINGS
// ==========================================
const upgradeLegacyDefaultSlides = (slides) => {
  if (!Array.isArray(slides)) return DEFAULT_HERO_SLIDES;
  return slides.map((s) => {
    if (!s || typeof s !== 'object') return s;
    const img = String(s.image || '').trim();
    if (img === '/banners/hero-banner-2.jpg') {
      return { ...s, image: '/banners/hero-banner-2-wide.jpg', fitMode: 'cover' };
    }
    if (img === '/banners/hero-banner-3.jpg') {
      return { ...s, image: '/banners/hero-banner-3-wide.jpg', fitMode: 'cover' };
    }
    return s;
  });
};

router.get('/banners', async (req, res) => {
  const extractBannerAssets = async (raw = {}) => {
    const slides = Array.isArray(raw?.heroSlides) ? upgradeLegacyDefaultSlides(raw.heroSlides) : DEFAULT_HERO_SLIDES;
    let changed = false;
    const cleanedSlides = await Promise.all(
      slides.map(async (s, idx) => {
        if (s && typeof s.image === 'string' && s.image.startsWith('data:image/')) {
          const extracted = await persistBase64BannerImage(s.image, `hero-${idx}`);
          if (extracted !== s.image) {
            changed = true;
            return { ...s, image: extracted };
          }
        }
        return s;
      })
    );
    const cleanField = async (val, prefix) => {
      if (typeof val === 'string' && val.startsWith('data:image/')) {
        const extracted = await persistBase64BannerImage(val, prefix);
        if (extracted !== val) changed = true;
        return extracted;
      }
      return val;
    };
    const result = {
      ...DEFAULT_BANNER_SETTINGS,
      ...raw,
      homeHeroImage: await cleanField(raw?.homeHeroImage || DEFAULT_BANNER_SETTINGS.homeHeroImage, 'home-hero'),
      aboutHeroImage: await cleanField(raw?.aboutHeroImage || DEFAULT_BANNER_SETTINGS.aboutHeroImage, 'about-hero'),
      quickOrderBannerImage: await cleanField(raw?.quickOrderBannerImage ?? DEFAULT_BANNER_SETTINGS.quickOrderBannerImage, 'quick-order'),
      heroSlides: cleanedSlides
    };
    return { result, changed };
  };

  try {
    const setting = await SiteSetting.findOne({ key: 'banners' });
    if (setting && setting.value) {
      const { result, changed } = await extractBannerAssets(setting.value);
      if (changed) {
        SiteSetting.findOneAndUpdate({ key: 'banners' }, { value: result }).catch(() => {});
      }
      return res.json({ success: true, banners: result });
    }
    const local = readLocalSettings();
    const { result, changed } = await extractBannerAssets(local?.banners);
    if (changed) {
      try {
        local.banners = result;
        writeLocalSettings(local);
      } catch (_) {}
    }
    return res.json({ success: true, banners: result });
  } catch (err) {
    console.warn('DB error fetching banner settings, using fallback:', err.message);
    const local = readLocalSettings();
    const { result } = await extractBannerAssets(local?.banners);
    return res.json({ success: true, banners: result });
  }
});

router.put('/banners', protect, adminOnly, async (req, res) => {
  try {
    const payload = req.body;
    if (!payload || typeof payload !== 'object') {
      return res.status(400).json({ success: false, message: 'Invalid payload' });
    }

    let existingBanners = {};
    try {
      const existingSetting = await SiteSetting.findOne({ key: 'banners' });
      if (existingSetting && existingSetting.value) existingBanners = existingSetting.value;
    } catch (_) {
      const local = readLocalSettings();
      existingBanners = local?.banners || {};
    }

    const updatedBanners = {
      homeHeroImage: await persistBase64BannerImage(payload.homeHeroImage || existingBanners.homeHeroImage || DEFAULT_BANNER_SETTINGS.homeHeroImage, 'home-hero'),
      aboutHeroImage: await persistBase64BannerImage(payload.aboutHeroImage || existingBanners.aboutHeroImage || DEFAULT_BANNER_SETTINGS.aboutHeroImage, 'about-hero'),
      quickOrderBannerImage: await persistBase64BannerImage(payload.quickOrderBannerImage !== undefined ? payload.quickOrderBannerImage : (existingBanners.quickOrderBannerImage || ''), 'quick-order'),
      heroSlides: Array.isArray(payload.heroSlides)
        ? await sanitizeHeroSlides(payload.heroSlides)
        : (Array.isArray(existingBanners.heroSlides) ? existingBanners.heroSlides : DEFAULT_HERO_SLIDES)
    };

    let dbSaved = false;
    let dbErrorMsg = '';
    try {
      await SiteSetting.findOneAndUpdate(
        { key: 'banners' },
        { value: updatedBanners },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
      dbSaved = true;
    } catch (dbErr) {
      dbErrorMsg = dbErr.message;
      console.warn('Could not save banners to MongoDB, saving locally:', dbErr.message);
    }

    let localSaved = false;
    try {
      const currentLocal = readLocalSettings();
      currentLocal.banners = updatedBanners;
      writeLocalSettings(currentLocal);
      localSaved = fs.existsSync(SETTINGS_FILE);
    } catch (_) {}

    if (!dbSaved && !localSaved) {
      return res.status(500).json({
        success: false,
        message: 'Could not persist banner settings to database or local storage'
      });
    }

    return res.json({ success: true, message: 'Banner images updated successfully', banners: updatedBanners });
  } catch (err) {
    console.error('Error updating banner settings:', err);
    return res.status(500).json({ success: false, message: 'Failed to update banner settings' });
  }
});

// ==========================================
// 4. BRANDS & CATEGORIES (HOME CONTENT)
// ==========================================
router.get('/home-content', async (req, res) => {
  const buildHomeContentResponse = (raw = {}) => ({
    success: true,
    brands: Array.isArray(raw?.brands) && raw.brands.length > 0 ? raw.brands : DEFAULT_BRANDS,
    categories: Array.isArray(raw?.categories) ? sanitizeCategories(raw.categories) : DEFAULT_CATEGORIES,
    categorySection: sanitizeCategorySection(raw?.categorySection)
  });

  try {
    const setting = await SiteSetting.findOne({ key: 'home_content' });
    if (setting && setting.value) {
      return res.json(buildHomeContentResponse(setting.value));
    }
    const local = readLocalSettings();
    return res.json(buildHomeContentResponse(local));
  } catch (err) {
    console.warn('DB error fetching home content, using fallback:', err.message);
    const local = readLocalSettings();
    return res.json(buildHomeContentResponse(local));
  }
});

router.put('/home-content', protect, adminOnly, async (req, res) => {
  try {
    const payload = req.body && typeof req.body === 'object' ? req.body : {};

    let existingContent = {};
    try {
      const existingSetting = await SiteSetting.findOne({ key: 'home_content' });
      if (existingSetting && existingSetting.value && typeof existingSetting.value === 'object') {
        existingContent = existingSetting.value;
      }
    } catch (_) {
      const local = readLocalSettings();
      existingContent = {
        brands: local?.brands,
        categories: local?.categories,
        categorySection: local?.categorySection
      };
    }

    const rawCategories = Array.isArray(payload.categories)
      ? sanitizeCategories(payload.categories)
      : (Array.isArray(existingContent.categories) ? sanitizeCategories(existingContent.categories) : DEFAULT_CATEGORIES);
    const persistedCategories = await Promise.all(
      rawCategories.map(async (cat, idx) => (
        cat && typeof cat.image === 'string' && cat.image.startsWith('data:image/')
          ? { ...cat, image: await persistBase64BannerImage(cat.image, `cat-${idx}`) }
          : cat
      ))
    );

    const updatedContent = {
      brands: Array.isArray(payload.brands) && payload.brands.length > 0
        ? payload.brands
        : (Array.isArray(existingContent.brands) && existingContent.brands.length > 0 ? existingContent.brands : DEFAULT_BRANDS),
      categories: persistedCategories,
      categorySection: payload.categorySection !== undefined
        ? sanitizeCategorySection(payload.categorySection)
        : sanitizeCategorySection(existingContent.categorySection)
    };

    let dbSaved = false;
    try {
      await SiteSetting.findOneAndUpdate(
        { key: 'home_content' },
        { value: updatedContent },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
      dbSaved = true;
    } catch (dbErr) {
      console.warn('Could not save home content to MongoDB, saving locally:', dbErr.message);
    }

    let localSaved = false;
    try {
      const currentLocal = readLocalSettings();
      currentLocal.brands = updatedContent.brands;
      currentLocal.categories = updatedContent.categories;
      currentLocal.categorySection = updatedContent.categorySection;
      writeLocalSettings(currentLocal);
      localSaved = fs.existsSync(SETTINGS_FILE);
    } catch (_) {}

    if (!dbSaved && !localSaved) {
      return res.status(500).json({
        success: false,
        message: 'Could not persist Shop By Category settings to database or local storage'
      });
    }

    return res.json({ success: true, message: 'Home content updated successfully', ...updatedContent });
  } catch (err) {
    console.error('Error updating home content:', err);
    return res.status(500).json({ success: false, message: 'Failed to update home content' });
  }
});

// ==========================================
// 5. NEW LAUNCH SPOTLIGHT SETTINGS
// ==========================================
router.get('/new-launch', async (req, res) => {
  try {
    const setting = await SiteSetting.findOne({ key: 'new_launch' });
    if (setting && setting.value) {
      return res.json({ success: true, data: { ...DEFAULT_NEW_LAUNCH_SETTINGS, ...setting.value } });
    }
    const local = readLocalSettings();
    return res.json({ success: true, data: { ...DEFAULT_NEW_LAUNCH_SETTINGS, ...(local?.newLaunch || {}) } });
  } catch (err) {
    console.warn('DB error fetching new launch settings, using fallback:', err.message);
    const local = readLocalSettings();
    return res.json({ success: true, data: { ...DEFAULT_NEW_LAUNCH_SETTINGS, ...(local?.newLaunch || {}) } });
  }
});

router.put('/new-launch', protect, adminOnly, async (req, res) => {
  try {
    const payload = req.body;
    if (!payload || typeof payload !== 'object') {
      return res.status(400).json({ success: false, message: 'Invalid payload' });
    }

    const updated = {
      ...DEFAULT_NEW_LAUNCH_SETTINGS,
      ...payload
    };
    if (typeof updated.image === 'string' && updated.image.startsWith('data:image/')) {
      updated.image = await persistBase64BannerImage(updated.image, 'new-launch');
    }

    try {
      await SiteSetting.findOneAndUpdate(
        { key: 'new_launch' },
        { value: updated },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
    } catch (dbErr) {
      console.warn('Could not save new launch settings to MongoDB, saving locally:', dbErr.message);
    }

    const currentLocal = readLocalSettings();
    currentLocal.newLaunch = updated;
    writeLocalSettings(currentLocal);

    return res.json({ success: true, message: 'New Launch settings updated successfully', data: updated });
  } catch (err) {
    console.error('Error updating new launch settings:', err);
    return res.status(500).json({ success: false, message: 'Failed to update new launch settings' });
  }
});

// ==========================================
// 6. EMAIL GATEWAY & NOTIFICATION SETTINGS
// ==========================================
router.get('/email-config', protect, adminOnly, async (req, res) => {
  try {
    const cfg = await getResolvedEmailConfig();
    const mask = (v) => (v && v.length > 8 ? `${v.slice(0, 4)}...${v.slice(-4)}` : v ? 'Configured' : '');
    return res.json({
      success: true,
      data: {
        provider: cfg.provider,
        fromEmail: cfg.fromEmail,
        superAdminEmail: cfg.superAdminEmail,
        smtpHost: cfg.smtpHost,
        smtpPort: cfg.smtpPort,
        smtpUser: cfg.smtpUser,
        relayUrl: cfg.relayUrl,
        hasResendKey: Boolean(cfg.resendApiKey),
        resendKeyMasked: mask(cfg.resendApiKey),
        hasBrevoKey: Boolean(cfg.brevoApiKey),
        brevoKeyMasked: mask(cfg.brevoApiKey),
        hasRelayUrl: Boolean(cfg.relayUrl),
        hasSmtpPass: Boolean(cfg.smtpPass),
        diagnostics: getEmailDiagnostics(),
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.put('/email-config', protect, adminOnly, async (req, res) => {
  try {
    const body = req.body || {};
    const existing = await SiteSetting.findOne({ key: 'email_credentials' });
    const prev = existing && existing.value && typeof existing.value === 'object' ? existing.value : {};

    const updated = {
      provider: typeof body.provider === 'string' && body.provider.trim() ? body.provider.trim().toLowerCase() : (prev.provider || 'auto'),
      fromEmail: typeof body.fromEmail === 'string' && body.fromEmail.trim() ? body.fromEmail.trim() : (prev.fromEmail || '"Niyansh Pharma Wholesale" <info@niyanshpharma.com>'),
      superAdminEmail: typeof body.superAdminEmail === 'string' && body.superAdminEmail.trim() ? body.superAdminEmail.trim() : (prev.superAdminEmail || 'info@niyanshpharma.com'),
      smtpHost: typeof body.smtpHost === 'string' && body.smtpHost.trim() ? body.smtpHost.trim() : (prev.smtpHost || 'smtpout.secureserver.net'),
      smtpPort: Number(body.smtpPort) || prev.smtpPort || 465,
      smtpUser: typeof body.smtpUser === 'string' && body.smtpUser.trim() ? body.smtpUser.trim() : (prev.smtpUser || 'info@niyanshpharma.com'),
      smtpPass: typeof body.smtpPass === 'string' && body.smtpPass.trim() ? body.smtpPass.trim() : (prev.smtpPass || ''),
      resendApiKey: typeof body.resendApiKey === 'string' && body.resendApiKey.trim() ? body.resendApiKey.trim() : (body.clearResendKey ? '' : (prev.resendApiKey || '')),
      brevoApiKey: typeof body.brevoApiKey === 'string' && body.brevoApiKey.trim() ? body.brevoApiKey.trim() : (body.clearBrevoKey ? '' : (prev.brevoApiKey || '')),
      relayUrl: typeof body.relayUrl === 'string' ? body.relayUrl.trim() : (prev.relayUrl || ''),
      relaySecret: typeof body.relaySecret === 'string' && body.relaySecret.trim() ? body.relaySecret.trim() : (prev.relaySecret || ''),
    };

    await SiteSetting.findOneAndUpdate(
      { key: 'email_credentials' },
      { value: updated },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    invalidateEmailConfigCache();

    return res.json({ success: true, message: 'Email gateway settings saved to MySQL database.' });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to save email settings: ' + err.message });
  }
});

router.post('/email-test', protect, adminOnly, async (req, res) => {
  try {
    const cfg = await getResolvedEmailConfig();
    const target = String(req.body?.to || req.user?.email || cfg.superAdminEmail || 'info@niyanshpharma.com').trim();
    const result = await dispatchEmail({
      to: target,
      subject: 'Niyansh Pharma — Live Email Gateway Test',
      html: `<div style="font-family:sans-serif;padding:20px;border:1px solid #cbd5e1;border-radius:10px;max-width:520px;">
        <h2 style="color:#0c3d6c;margin-top:0;">Niyansh Pharma Email Gateway Active</h2>
        <p>This confirms transactional KYC registration, approval, and rejection emails are working cleanly from your live server.</p>
        <p style="font-size:12px;color:#64748b;">Sent at: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST</p>
      </div>`,
      text: 'Niyansh Pharma Email Gateway test succeeded.',
      relayPayload: { type: 'test' },
    });

    if (!result.success) {
      return res.status(502).json({
        success: false,
        message: result.error || 'Email delivery failed on live server.',
        diagnostics: getEmailDiagnostics(),
      });
    }

    return res.json({
      success: true,
      message: `Test email sent to ${target} via ${result.method}.`,
      method: result.method,
      messageId: result.messageId || null,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ==========================================
// 7. PER-SERVICE EMAIL ROUTING SETTINGS
// ==========================================
const DEFAULT_SERVICES_EMAIL_ROUTING = {
  manufacturing: {
    label: 'Contract Manufacturing',
    notifyEmail: 'production@niyanshpharma.com',
    autoAckUser: true,
  },
  partner: {
    label: 'Distribution & Supply',
    notifyEmail: 'marketing@niyanshpharma.com',
    autoAckUser: true,
  },
  supplier: {
    label: 'Third Party Manufacturing',
    notifyEmail: 'sales@niyanshpharma.com',
    autoAckUser: true,
  },
  career: {
    label: 'Career With Us',
    notifyEmail: 'career@niyanshpharma.com',
    autoAckUser: true,
  },
};

router.get('/services-email-routing', protect, adminOnly, async (req, res) => {
  try {
    const cfg = await getResolvedEmailConfig();
    const fallbackEmail = cfg.superAdminEmail || 'info@niyanshpharma.com';
    const setting = await SiteSetting.findOne({ key: 'services_email_routing' });
    const saved = setting && setting.value && typeof setting.value === 'object' ? setting.value : {};

    const merged = {};
    for (const key of Object.keys(DEFAULT_SERVICES_EMAIL_ROUTING)) {
      const def = DEFAULT_SERVICES_EMAIL_ROUTING[key];
      const cur = saved[key] && typeof saved[key] === 'object' ? saved[key] : {};
      merged[key] = {
        label: def.label,
        notifyEmail: String(cur.notifyEmail || def.notifyEmail || fallbackEmail).trim(),
        autoAckUser: cur.autoAckUser !== false,
      };
    }

    return res.json({ success: true, data: merged });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.put('/services-email-routing', protect, adminOnly, async (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const setting = await SiteSetting.findOne({ key: 'services_email_routing' });
    const prev = setting && setting.value && typeof setting.value === 'object' ? setting.value : {};

    const updated = {};
    for (const key of Object.keys(DEFAULT_SERVICES_EMAIL_ROUTING)) {
      const def = DEFAULT_SERVICES_EMAIL_ROUTING[key];
      const incoming = body[key] && typeof body[key] === 'object' ? body[key] : {};
      const prior = prev[key] && typeof prev[key] === 'object' ? prev[key] : {};
      updated[key] = {
        label: def.label,
        notifyEmail: String(incoming.notifyEmail !== undefined ? incoming.notifyEmail : (prior.notifyEmail || def.notifyEmail)).trim(),
        autoAckUser: incoming.autoAckUser !== undefined ? Boolean(incoming.autoAckUser) : (prior.autoAckUser !== false),
      };
    }

    await SiteSetting.findOneAndUpdate(
      { key: 'services_email_routing' },
      { value: updated },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    return res.json({
      success: true,
      message: 'Service email routing settings saved successfully.',
      data: updated,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to save service routing: ' + err.message });
  }
});

// =========================================================================
// 8. WEBSITE MAINTENANCE MODE (SUPERADMIN ONLY TOGGLE + HISTORY + EMAIL BROADCAST)
// =========================================================================
router.get('/maintenance-status', async (req, res) => {
  try {
    const state = await getMaintenanceState();
    return res.json({
      success: true,
      enabled: Boolean(state.enabled),
      note: state.note || '',
      updatedAt: state.updatedAt || null,
    });
  } catch (err) {
    return res.json({ success: true, enabled: false, note: '', updatedAt: null });
  }
});

router.get('/maintenance-admin', protect, superAdminOnly, async (req, res) => {
  try {
    const state = await getMaintenanceState({ forceRefresh: true });
    return res.json({ success: true, ...state });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load maintenance state: ' + err.message });
  }
});

router.post('/maintenance-toggle', protect, superAdminOnly, async (req, res) => {
  try {
    const { enabled, note = '' } = req.body || {};
    const targetEnabled = Boolean(enabled);

    const { state, historyEntryId } = await setMaintenanceState({
      enabled: targetEnabled,
      note,
      user: req.user,
    });

    logAuditEvent({
      req,
      user: req.user,
      action: targetEnabled ? 'MAINTENANCE_MODE_ENABLED' : 'MAINTENANCE_MODE_DISABLED',
      category: 'SETTINGS',
      targetId: historyEntryId,
      targetName: 'Website Maintenance Mode',
      details: `SuperAdmin ${req.user?.name || req.user?.email} turned Maintenance Mode ${targetEnabled ? 'ON' : 'OFF'}.${note ? ` Note: ${note}` : ''}`,
    });

    const broadcastPromise = broadcastMaintenanceEmails({
      enabled: targetEnabled,
      note: state.note,
      changedByName: req.user?.name || 'Niyansh Super Admin',
    }).then(async (stats) => {
      await updateHistoryEmailStats(historyEntryId, stats);
      return stats;
    });

    const emailSummary = await Promise.race([
      broadcastPromise,
      new Promise((resolve) => setTimeout(() => resolve({ pending: true, emailsTotal: 0, emailsSent: 0, emailsFailed: 0 }), 10000)),
    ]);

    const latestState = await getMaintenanceState({ forceRefresh: true });

    return res.json({
      success: true,
      message: targetEnabled
        ? 'Maintenance Mode enabled. Public & Chemist portals are now locked.'
        : 'Maintenance Mode disabled. Public & Chemist portals are back online.',
      state: latestState,
      emailSummary,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to toggle maintenance mode: ' + err.message });
  }
});

module.exports = router;
