const express = require('express');
const crypto = require('crypto');
const Product = require('../models/Product');
const Company = require('../models/Company');
const { getIndexNowKey } = require('../utils/indexNow');

const router = express.Router();

const BASE_URL = 'https://niyanshpharma.com';
const SITEMAP_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const SITEMAP_CACHE_CONTROL = 'public, max-age=300, stale-while-revalidate=600';

// In-memory cache keyed by 'index' | 'pages' | 'products' | 'companies'
const sitemapCache = new Map();

/**
 * Invalidate all cached sitemaps so product/company updates go live immediately.
 */
function invalidateSitemapCache() {
  sitemapCache.clear();
}

function getCachedSitemap(key) {
  const entry = sitemapCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.generatedAt > SITEMAP_CACHE_TTL_MS) {
    sitemapCache.delete(key);
    return null;
  }
  return entry;
}

function setCachedSitemap(key, xml, meta = {}) {
  const etag = `"${crypto.createHash('sha1').update(xml).digest('hex')}"`;
  const entry = {
    xml,
    etag,
    generatedAt: Date.now(),
    ...meta,
  };
  sitemapCache.set(key, entry);
  return entry;
}

function sendXmlWithCache(req, res, entry) {
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', SITEMAP_CACHE_CONTROL);
  res.setHeader('ETag', entry.etag);

  const ifNoneMatch = req.headers['if-none-match'];
  if (ifNoneMatch && ifNoneMatch.split(',').map((s) => s.trim()).includes(entry.etag)) {
    return res.status(304).end();
  }
  return res.status(200).send(entry.xml);
}

/**
 * Format a Date-like value to W3C date (YYYY-MM-DD)
 */
function formatDate(date) {
  try {
    if (!date) return new Date().toISOString().split('T')[0];
    const parsed = new Date(date);
    if (Number.isNaN(parsed.getTime())) {
      return new Date().toISOString().split('T')[0];
    }
    return parsed.toISOString().split('T')[0];
  } catch {
    return new Date().toISOString().split('T')[0];
  }
}

/**
 * Strip illegal XML 1.0 control characters and escape XML entities.
 */
function escapeXml(unsafe) {
  if (unsafe === null || unsafe === undefined) return '';
  const cleaned = String(unsafe).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
  return cleaned.replace(/[<>&'"]/g, (c) => {
    switch (c) {
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '&': return '&amp;';
      case '\'': return '&apos;';
      case '"': return '&quot;';
      default: return c;
    }
  });
}

/**
 * Normalize an image URL for Google Image Sitemap (<image:loc>).
 * Rejects data: URIs, empty strings, and known placeholder domains.
 */
function normalizeSitemapImageUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (/^data:/i.test(trimmed) || /^blob:/i.test(trimmed) || /^javascript:/i.test(trimmed)) {
    return null;
  }
  if (trimmed.includes('unsplash.com') || trimmed.includes('placeholder.com')) {
    return null;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith('/')) {
    return `${BASE_URL}${trimmed}`;
  }
  return null;
}

const STATIC_PUBLIC_PAGES = [
  { path: '/', priority: '1.0', changefreq: 'daily' },
  { path: '/products', priority: '0.9', changefreq: 'daily' },
  { path: '/our-products', priority: '0.9', changefreq: 'weekly' },
  { path: '/companies', priority: '0.8', changefreq: 'weekly' },
  { path: '/about', priority: '0.7', changefreq: 'monthly' },
  { path: '/contact', priority: '0.8', changefreq: 'monthly' },
  { path: '/career', priority: '0.6', changefreq: 'monthly' },
  { path: '/partner', priority: '0.8', changefreq: 'monthly' },
  { path: '/supplier', priority: '0.8', changefreq: 'monthly' },
  { path: '/manufacturing', priority: '0.8', changefreq: 'monthly' },
  { path: '/privacy-policy', priority: '0.4', changefreq: 'yearly' },
  { path: '/delete-account', priority: '0.3', changefreq: 'yearly' },
];

async function buildPagesSitemapEntry() {
  const cached = getCachedSitemap('pages');
  if (cached) return cached;

  const today = formatDate(new Date());
  let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
  xml += `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`;

  for (const page of STATIC_PUBLIC_PAGES) {
    xml += `  <url>\n`;
    xml += `    <loc>${escapeXml(`${BASE_URL}${page.path}`)}</loc>\n`;
    xml += `    <lastmod>${today}</lastmod>\n`;
    xml += `    <changefreq>${page.changefreq}</changefreq>\n`;
    xml += `    <priority>${page.priority}</priority>\n`;
    xml += `  </url>\n`;
  }

  xml += `</urlset>`;
  return setCachedSitemap('pages', xml, { count: STATIC_PUBLIC_PAGES.length, lastmod: today });
}

async function buildProductsSitemapEntry() {
  const cached = getCachedSitemap('products');
  if (cached) return cached;

  const products = await Product.find({
    isActive: { $ne: false },
    verificationStatus: { $ne: 'pending_review' },
  })
    .sort({ updatedAt: -1 })
    .limit(50000)
    .lean();

  let latestDate = null;
  let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
  xml += `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n`;
  xml += `        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n`;

  for (const p of products) {
    if (!p || !p._id) continue;
    const modDate = formatDate(p.updatedAt || p.createdAt);
    if (!latestDate || modDate > latestDate) latestDate = modDate;

    const loc = `${BASE_URL}/products/${encodeURIComponent((p.slug && String(p.slug).trim()) || String(p._id))}`;
    const priority = p.featured ? '0.9' : '0.8';
    const rawImages = [
      p.imageUrl,
      ...(Array.isArray(p.images) ? p.images : []),
    ];
    const uniqueImages = [];
    const seen = new Set();
    for (const raw of rawImages) {
      const normalized = normalizeSitemapImageUrl(raw);
      if (normalized && !seen.has(normalized)) {
        seen.add(normalized);
        uniqueImages.push(normalized);
      }
    }

    const imageTitle = p.name
      ? `${p.name}${p.brand || p.company ? ` - ${p.brand || p.company}` : ''}`
      : 'Niyansh Pharma Product';

    xml += `  <url>\n`;
    xml += `    <loc>${escapeXml(loc)}</loc>\n`;
    xml += `    <lastmod>${modDate}</lastmod>\n`;
    xml += `    <changefreq>weekly</changefreq>\n`;
    xml += `    <priority>${priority}</priority>\n`;
    for (const imgUrl of uniqueImages.slice(0, 5)) {
      xml += `    <image:image>\n`;
      xml += `      <image:loc>${escapeXml(imgUrl)}</image:loc>\n`;
      xml += `      <image:title>${escapeXml(imageTitle)}</image:title>\n`;
      xml += `    </image:image>\n`;
    }
    xml += `  </url>\n`;
  }

  xml += `</urlset>`;
  return setCachedSitemap('products', xml, {
    count: products.length,
    lastmod: latestDate || formatDate(new Date()),
  });
}

async function buildCompaniesSitemapEntry() {
  const cached = getCachedSitemap('companies');
  if (cached) return cached;

  const companies = await Company.find({ isPublished: { $ne: false } })
    .sort({ updatedAt: -1 })
    .limit(5000)
    .lean();

  let latestDate = null;
  let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
  xml += `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n`;
  xml += `        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n`;

  for (const c of companies) {
    if (!c || !c._id) continue;
    const modDate = formatDate(c.updatedAt || c.createdAt);
    if (!latestDate || modDate > latestDate) latestDate = modDate;

    const loc = `${BASE_URL}/companies/${encodeURIComponent((c.slug && String(c.slug).trim()) || String(c._id))}`;
    const logoUrl = normalizeSitemapImageUrl(c.logoUrl);

    xml += `  <url>\n`;
    xml += `    <loc>${escapeXml(loc)}</loc>\n`;
    xml += `    <lastmod>${modDate}</lastmod>\n`;
    xml += `    <changefreq>weekly</changefreq>\n`;
    xml += `    <priority>0.7</priority>\n`;
    if (logoUrl) {
      xml += `    <image:image>\n`;
      xml += `      <image:loc>${escapeXml(logoUrl)}</image:loc>\n`;
      xml += `      <image:title>${escapeXml(c.name || 'Pharmaceutical Company')}</image:title>\n`;
      xml += `    </image:image>\n`;
    }
    xml += `  </url>\n`;
  }

  xml += `</urlset>`;
  return setCachedSitemap('companies', xml, {
    count: companies.length,
    lastmod: latestDate || formatDate(new Date()),
  });
}

async function buildSitemapIndexEntry() {
  const cached = getCachedSitemap('index');
  if (cached) return cached;

  const today = formatDate(new Date());
  const childSitemaps = [
    { loc: `${BASE_URL}/sitemap-pages.xml`, lastmod: getCachedSitemap('pages')?.lastmod || today },
    { loc: `${BASE_URL}/sitemap-products.xml`, lastmod: getCachedSitemap('products')?.lastmod || today },
    { loc: `${BASE_URL}/sitemap-companies.xml`, lastmod: getCachedSitemap('companies')?.lastmod || today },
  ];

  let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
  xml += `<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`;
  for (const item of childSitemaps) {
    xml += `  <sitemap>\n`;
    xml += `    <loc>${escapeXml(item.loc)}</loc>\n`;
    xml += `    <lastmod>${item.lastmod}</lastmod>\n`;
    xml += `  </sitemap>\n`;
  }
  xml += `</sitemapindex>`;

  return setCachedSitemap('index', xml, { count: childSitemaps.length });
}

// @desc    Enterprise Sitemap Index
// @route   GET /sitemap.xml
// @access  Public
router.get('/sitemap.xml', async (req, res) => {
  try {
    const entry = await buildSitemapIndexEntry();
    return sendXmlWithCache(req, res, entry);
  } catch (err) {
    console.error('Sitemap index generation error:', err);
    return res.status(500).send('Error generating sitemap index');
  }
});

// @desc    Static Public Pages Sitemap
// @route   GET /sitemap-pages.xml
// @access  Public
router.get('/sitemap-pages.xml', async (req, res) => {
  try {
    const entry = await buildPagesSitemapEntry();
    return sendXmlWithCache(req, res, entry);
  } catch (err) {
    console.error('Pages sitemap generation error:', err);
    return res.status(500).send('Error generating pages sitemap');
  }
});

// @desc    Dynamic Products Sitemap with Image Extensions
// @route   GET /sitemap-products.xml
// @access  Public
router.get('/sitemap-products.xml', async (req, res) => {
  try {
    const entry = await buildProductsSitemapEntry();
    return sendXmlWithCache(req, res, entry);
  } catch (err) {
    console.error('Products sitemap generation error:', err);
    return res.status(500).send('Error generating products sitemap');
  }
});

// @desc    Dynamic Companies Sitemap with Image Extensions
// @route   GET /sitemap-companies.xml
// @access  Public
router.get('/sitemap-companies.xml', async (req, res) => {
  try {
    const entry = await buildCompaniesSitemapEntry();
    return sendXmlWithCache(req, res, entry);
  } catch (err) {
    console.error('Companies sitemap generation error:', err);
    return res.status(500).send('Error generating companies sitemap');
  }
});

// @desc    robots.txt for Search Engine Crawlers
// @route   GET /robots.txt
// @access  Public
router.get('/robots.txt', (req, res) => {
  const content = `# Niyansh Pharma robots.txt
User-agent: *
Allow: /
Allow: /products
Allow: /our-products
Allow: /companies
Allow: /about
Allow: /contact
Allow: /career
Allow: /partner
Allow: /supplier
Allow: /manufacturing
Allow: /privacy-policy
Allow: /delete-account
Disallow: /admin
Disallow: /admin/
Disallow: /api/
Disallow: /dashboard
Disallow: /my-orders
Disallow: /portal
Disallow: /retailer-dashboard
Disallow: /quick-order
Disallow: /order
Disallow: /order-confirmation
Disallow: /ledger
Disallow: /outstanding
Disallow: /outstanding-ledger
Disallow: /security-check

Sitemap: ${BASE_URL}/sitemap.xml
`;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  return res.status(200).send(content);
});

router.invalidateSitemapCache = invalidateSitemapCache;

// @desc    IndexNow verification key file
// @route   GET /:key.txt
// @access  Public
router.get(`/${getIndexNowKey()}.txt`, (req, res) => {
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  return res.status(200).send(getIndexNowKey());
});

module.exports = router;
