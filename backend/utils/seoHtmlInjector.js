const fs = require('fs');
const path = require('path');
const Product = require('../models/Product');
const Company = require('../models/Company');

const SITE_ORIGIN = 'https://niyanshpharma.com';

const STATIC_ROUTE_META = {
  '/products': {
    title: 'Wholesale Medicine Catalog | Niyansh Pharma',
    description:
      'Browse 5,000+ genuine wholesale pharmaceuticals, tablets, capsules, injectables, syrups, OTC and surgical medical supplies at Niyansh Pharma, Rajkot.',
  },
  '/our-products': {
    title: 'Daxia Healthcare & House Brands | Niyansh Pharma',
    description:
      'Explore exclusive wholesale formulations, WHO-GMP certified tablets, syrups, and critical care products by Daxia Healthcare & Niyansh Pharma.',
  },
  '/companies': {
    title: 'Pharmaceutical Manufacturers & Brands Directory | Niyansh Pharma',
    description:
      'Authorized wholesale stockist for top Indian & multinational pharma companies including Abbott, Cipla, Sun Pharma, Mankind, Alkem, Zydus, and Lupin.',
  },
  '/about': {
    title: 'About Niyansh Pharma | Wholesale Pharma Distributor Since Rajkot',
    description:
      'Learn about Niyansh Pharma — trusted B2B pharmaceutical wholesale distributor in Rajkot, Gujarat delivering genuine WHO-GMP medicines and cold-chain supplies.',
  },
  '/contact': {
    title: 'Contact Niyansh Pharma | Rajkot Wholesale Dispatch Hub',
    description:
      'Contact Niyansh Pharma in Rajkot, Gujarat for wholesale medicine orders, chemist account registration, and bulk pharmaceutical enquiries.',
  },
  '/partner': {
    title: 'Become a Wholesale Partner & Chemist | Niyansh Pharma',
    description:
      'Register your medical store or pharmacy with Niyansh Pharma for wholesale PTR rates, B2B credit ledger, and fast dispatch across Gujarat.',
  },
  '/supplier': {
    title: 'Become a Pharma Supplier / C&F Partner | Niyansh Pharma',
    description:
      'Partner with Niyansh Pharma as a pharmaceutical manufacturer or supplier to expand wholesale distribution across Saurashtra and Gujarat.',
  },
  '/manufacturing': {
    title: 'Third-Party Pharma Manufacturing & PCD Franchise | Niyansh Pharma',
    description:
      'WHO-GMP & ISO-certified third-party pharmaceutical manufacturing and PCD pharma franchise services by Niyansh Pharma in Gujarat.',
  },
  '/career': {
    title: 'Careers at Niyansh Pharma | Join Our Pharma Distribution Team',
    description:
      'Explore job openings in pharmaceutical sales, warehouse dispatch, billing, and B2B operations at Niyansh Pharma, Rajkot.',
  },
};

const NOINDEX_PREFIXES = [
  '/admin',
  '/dashboard',
  '/my-orders',
  '/portal',
  '/retailer-dashboard',
  '/quick-order',
  '/order',
  '/order-confirmation',
  '/ledger',
  '/outstanding',
  '/outstanding-ledger',
];

function isNoindexPath(cleanPath) {
  return NOINDEX_PREFIXES.some((prefix) => cleanPath === prefix || cleanPath.startsWith(`${prefix}/`));
}

function escapeRegex(str) {
  return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

let cachedHtml = null;
let cachedMtimeMs = 0;

function readIndexHtml(frontendDist) {
  const indexPath = path.join(frontendDist, 'index.html');
  const stat = fs.statSync(indexPath);
  if (!cachedHtml || stat.mtimeMs !== cachedMtimeMs) {
    cachedHtml = fs.readFileSync(indexPath, 'utf8');
    cachedMtimeMs = stat.mtimeMs;
  }
  return cachedHtml;
}

function escapeHtmlAttr(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlText(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function toAbsoluteImageUrl(urlOrPath) {
  if (!urlOrPath) return `${SITE_ORIGIN}/logo.jpg`;
  if (/^https?:\/\//i.test(urlOrPath)) return urlOrPath;
  const normalized = urlOrPath.startsWith('/') ? urlOrPath : `/${urlOrPath}`;
  return `${SITE_ORIGIN}${normalized}`;
}

function injectMetaIntoHtml(html, { title, description, canonicalPath, image, type = 'website', noindex = false, jsonLd = null, noscriptHtml = '' }) {
  let out = html;
  const cleanPath = canonicalPath === '/' ? '/' : canonicalPath.replace(/\/+$/, '');
  const canonicalUrl = `${SITE_ORIGIN}${cleanPath}`;
  const absImage = toAbsoluteImageUrl(image);

  if (title) {
    const safeTitle = escapeHtmlText(title);
    const safeTitleAttr = escapeHtmlAttr(title);
    out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
    out = out.replace(/<meta\s+name="title"\s+content="[^"]*"\s*\/?>/i, `<meta name="title" content="${safeTitleAttr}" />`);
    out = out.replace(/<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${safeTitleAttr}" />`);
    out = out.replace(/<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:title" content="${safeTitleAttr}" />`);
  }

  if (description) {
    const safeDescAttr = escapeHtmlAttr(description);
    out = out.replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i, `<meta name="description" content="${safeDescAttr}" />`);
    out = out.replace(/<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:description" content="${safeDescAttr}" />`);
    out = out.replace(/<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:description" content="${safeDescAttr}" />`);
  }

  out = out.replace(/<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i, `<link rel="canonical" href="${escapeHtmlAttr(canonicalUrl)}" />`);
  out = out.replace(/<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:url" content="${escapeHtmlAttr(canonicalUrl)}" />`);
  out = out.replace(/<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:type" content="${escapeHtmlAttr(type)}" />`);
  out = out.replace(/<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:image" content="${escapeHtmlAttr(absImage)}" />`);
  out = out.replace(/<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:image" content="${escapeHtmlAttr(absImage)}" />`);

  const robotsDirective = noindex ? 'noindex, nofollow' : 'index, follow';
  if (/<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i.test(out)) {
    out = out.replace(/<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i, `<meta name="robots" content="${robotsDirective}" />`);
  } else {
    out = out.replace(/<\/head>/i, `    <meta name="robots" content="${robotsDirective}" />\n  </head>`);
  }

  if (jsonLd) {
    const safeJson = JSON.stringify(jsonLd).replace(/<\/script/gi, '<\\/script');
    out = out.replace(/<\/head>/i, `    <script id="np-page-jsonld" type="application/ld+json">${safeJson}</script>\n  </head>`);
  }

  if (noscriptHtml) {
    out = out.replace(/<div\s+id="root"><\/div>/i, `<div id="root"></div>\n    <noscript>${noscriptHtml}</noscript>`);
  }

  return out;
}

async function resolveRouteSeo(reqPath) {
  const cleanPath = reqPath === '/' ? '/' : reqPath.replace(/\/+$/, '');

  if (isNoindexPath(cleanPath)) {
    return {
      title: 'Portal | Niyansh Pharma',
      canonicalPath: cleanPath,
      noindex: true,
    };
  }

  if (STATIC_ROUTE_META[cleanPath]) {
    return {
      ...STATIC_ROUTE_META[cleanPath],
      canonicalPath: cleanPath,
    };
  }

  const productMatch = cleanPath.match(/^\/products\/([^/]+)$/);
  if (productMatch) {
    const idOrSlug = decodeURIComponent(productMatch[1]).trim();
    try {
      let product = await Product.findOne({ slug: idOrSlug.toLowerCase() }).lean();
      if (!product && /^[a-fA-F0-9]{24}$/.test(idOrSlug)) {
        product = await Product.findById(idOrSlug).lean();
      }
      if (!product && idOrSlug) {
        product = await Product.findOne({
          $or: [
            { sku: idOrSlug },
            { name: new RegExp(`^${escapeRegex(idOrSlug)}$`, 'i') },
          ],
        }).lean();
      }
      if (product && product.verificationStatus !== 'pending_review') {
        const canonicalSlug = (product.slug && String(product.slug).trim()) || String(product._id);
        if (product.slug && idOrSlug !== product.slug) {
          return { redirectTo: `/products/${encodeURIComponent(product.slug)}` };
        }
        const canonicalRoute = `/products/${encodeURIComponent(canonicalSlug)}`;
        const title = (product.seoTitle && product.seoTitle.trim()) || `${product.name} | Niyansh Pharma`;
        const description =
          (product.seoDescription && product.seoDescription.trim()) ||
          product.description ||
          `${product.name}${product.composition ? ` (${product.composition})` : ''} wholesale medicine by ${product.brand || product.company || 'Niyansh Pharma'}.`;
        let image = product.imageUrl;
        if (!image && Array.isArray(product.images) && product.images.length > 0) {
          image = product.images[0];
        }
        const noscriptHtml = [
          `<main>`,
          `<h1>${escapeHtmlText(product.name)}</h1>`,
          `<p>${escapeHtmlText(description)}</p>`,
          `<ul>`,
          `<li>Brand / Manufacturer: ${escapeHtmlText(product.brand || product.company || 'Niyansh Pharma')}</li>`,
          product.composition ? `<li>Composition: ${escapeHtmlText(product.composition)}</li>` : '',
          product.form ? `<li>Dosage Form: ${escapeHtmlText(product.form)}</li>` : '',
          product.packing ? `<li>Packing: ${escapeHtmlText(product.packing)}</li>` : '',
          product.category ? `<li>Category: ${escapeHtmlText(product.category)}</li>` : '',
          Number(product.mrp || product.price || 0) > 0 ? `<li>MRP: INR ${Number(product.mrp || product.price).toFixed(2)}</li>` : '',
          `</ul>`,
          `</main>`,
        ].filter(Boolean).join('');
        return {
          title,
          description,
          canonicalPath: canonicalRoute,
          image,
          type: 'product',
          noscriptHtml,
          jsonLd: {
            '@context': 'https://schema.org',
            '@graph': [
              {
                '@type': 'Product',
                '@id': `${SITE_ORIGIN}${canonicalRoute}#product`,
                url: `${SITE_ORIGIN}${canonicalRoute}`,
                name: product.name,
                description,
                sku: product.sku || product._id,
                brand: {
                  '@type': 'Brand',
                  name: product.brand || product.company || 'Niyansh Pharma',
                },
                image: toAbsoluteImageUrl(image),
                offers: {
                  '@type': 'Offer',
                  url: `${SITE_ORIGIN}${canonicalRoute}`,
                  priceCurrency: 'INR',
                  price: Number(product.mrp || product.price || 0).toFixed(2),
                  availability: product.inStock === false ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
                  seller: { '@type': 'Organization', name: 'Niyansh Pharma' },
                },
              },
              {
                '@type': 'BreadcrumbList',
                itemListElement: [
                  { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_ORIGIN}/` },
                  { '@type': 'ListItem', position: 2, name: 'Products', item: `${SITE_ORIGIN}/products` },
                  { '@type': 'ListItem', position: 3, name: product.name, item: `${SITE_ORIGIN}${canonicalRoute}` },
                ],
              },
            ],
          },
        };
      }
      return {
        title: 'Product Not Found | Niyansh Pharma',
        description: 'The requested pharmaceutical product could not be found in the Niyansh Pharma wholesale catalog.',
        canonicalPath: cleanPath,
        noindex: true,
        statusCode: 404,
      };
    } catch (err) {
      // Transient DB error: return 503 so Googlebot retries instead of marking as Soft 404
      return {
        title: 'Temporarily Unavailable | Niyansh Pharma',
        canonicalPath: cleanPath,
        statusCode: 503,
      };
    }
  }

  const companyMatch = cleanPath.match(/^\/companies\/([^/]+)$/);
  if (companyMatch) {
    const idOrSlug = decodeURIComponent(companyMatch[1]).trim();
    try {
      let company = await Company.findOne({ slug: idOrSlug.toLowerCase() }).lean();
      if (!company && /^[a-fA-F0-9]{24}$/.test(idOrSlug)) {
        company = await Company.findById(idOrSlug).lean();
      }
      if (!company && idOrSlug) {
        company = await Company.findOne({ name: new RegExp(`^${escapeRegex(idOrSlug)}$`, 'i') }).lean();
      }
      if (company) {
        const canonicalSlug = (company.slug && String(company.slug).trim()) || String(company._id);
        if (company.slug && idOrSlug !== company.slug) {
          return { redirectTo: `/companies/${encodeURIComponent(company.slug)}` };
        }
        const canonicalRoute = `/companies/${encodeURIComponent(canonicalSlug)}`;
        const title = `${company.name} Wholesale Products | Niyansh Pharma`;
        const description =
          company.description ||
          `Order genuine ${company.name} wholesale medicines, tablets, syrups, and injectables from Niyansh Pharma, Rajkot.`;
        const noscriptHtml = [
          `<main>`,
          `<h1>${escapeHtmlText(company.name)} Wholesale Products</h1>`,
          `<p>${escapeHtmlText(description)}</p>`,
          company.location ? `<p>Location: ${escapeHtmlText(company.location)}</p>` : '',
          `</main>`,
        ].filter(Boolean).join('');
        return {
          title,
          description,
          canonicalPath: canonicalRoute,
          image: company.logoUrl || company.coverImageUrl,
          noscriptHtml,
          jsonLd: {
            '@context': 'https://schema.org',
            '@graph': [
              {
                '@type': 'Brand',
                '@id': `${SITE_ORIGIN}${canonicalRoute}#brand`,
                name: company.name,
                url: `${SITE_ORIGIN}${canonicalRoute}`,
                logo: company.logoUrl ? toAbsoluteImageUrl(company.logoUrl) : undefined,
                description,
              },
              {
                '@type': 'BreadcrumbList',
                itemListElement: [
                  { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_ORIGIN}/` },
                  { '@type': 'ListItem', position: 2, name: 'Companies', item: `${SITE_ORIGIN}/companies` },
                  { '@type': 'ListItem', position: 3, name: company.name, item: `${SITE_ORIGIN}${canonicalRoute}` },
                ],
              },
            ],
          },
        };
      }
      return {
        title: 'Company Not Found | Niyansh Pharma',
        description: 'The requested pharmaceutical manufacturer could not be found in the Niyansh Pharma directory.',
        canonicalPath: cleanPath,
        noindex: true,
        statusCode: 404,
      };
    } catch (err) {
      return {
        title: 'Temporarily Unavailable | Niyansh Pharma',
        canonicalPath: cleanPath,
        statusCode: 503,
      };
    }
  }

  return null;
}

async function sendSeoHtml(req, res, frontendDist) {
  try {
    const meta = await resolveRouteSeo(req.path);
    if (meta && meta.redirectTo) {
      return res.redirect(301, meta.redirectTo);
    }
    const baseHtml = readIndexHtml(frontendDist);
    const finalHtml = meta ? injectMetaIntoHtml(baseHtml, meta) : baseHtml;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    if (meta && meta.statusCode === 503) {
      res.setHeader('Retry-After', '60');
    }
    const httpStatus = (meta && meta.statusCode) || 200;
    return res.status(httpStatus).send(finalHtml);
  } catch (err) {
    return res.sendFile(path.join(frontendDist, 'index.html'));
  }
}

module.exports = {
  sendSeoHtml,
  injectMetaIntoHtml,
};
