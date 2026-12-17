const { getPool } = require('../config/db');

/**
 * Convert text into a clean, SEO-friendly URL slug.
 * Lowercase, alphanumeric + single hyphens, trimmed.
 */
function generateSlug(text, maxLen = 180) {
  if (!text || typeof text !== 'string') return '';
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLen)
    .replace(/-+$/g, '');
}

/**
 * Resolve a unique slug against a MySQLModel collection.
 * Appends a short deterministic suffix if the base slug is already taken by another record.
 */
async function ensureUniqueSlug(Model, baseText, excludeId = null, fallbackSeed = '') {
  let base = generateSlug(baseText);
  if (!base) {
    base = generateSlug(fallbackSeed) || 'item';
  }

  const query = { slug: base };
  if (excludeId) {
    query._id = { $ne: String(excludeId) };
  }
  const existing = await Model.findOne(query).select('_id').lean();
  if (!existing) {
    return base;
  }

  // Deterministic short suffix from excludeId if available, then incremental counter
  const shortId = excludeId ? String(excludeId).replace(/[^a-zA-Z0-9]/g, '').slice(-6).toLowerCase() : '';
  if (shortId) {
    const withId = `${base.slice(0, 170)}-${shortId}`;
    const conflict = await Model.findOne({
      slug: withId,
      ...(excludeId ? { _id: { $ne: String(excludeId) } } : {}),
    }).select('_id').lean();
    if (!conflict) {
      return withId;
    }
  }

  for (let i = 2; i <= 50; i++) {
    const candidate = `${base.slice(0, 170)}-${i}`;
    const conflict = await Model.findOne({
      slug: candidate,
      ...(excludeId ? { _id: { $ne: String(excludeId) } } : {}),
    }).select('_id').lean();
    if (!conflict) {
      return candidate;
    }
  }

  return `${base.slice(0, 160)}-${Date.now().toString(36)}`;
}

/**
 * Idempotently backfill missing `slug` values for existing products & companies
 * without overwriting any existing non-empty slugs.
 */
async function backfillMissingSlugs({ Product, Company } = {}) {
  const summary = { productsUpdated: 0, companiesUpdated: 0 };

  try {
    const pool = getPool();

    if (Product) {
      const [existingRows] = await pool.query('SELECT `_id`, `name`, `slug` FROM `products`');
      const usedSlugs = new Set();
      for (const row of existingRows) {
        if (row.slug && String(row.slug).trim()) {
          usedSlugs.add(String(row.slug).trim().toLowerCase());
        }
      }

      const updates = [];
      for (const row of existingRows) {
        if (row.slug && String(row.slug).trim()) continue;
        const base = generateSlug(row.name) || 'product';
        let candidate = base;
        if (usedSlugs.has(candidate)) {
          const shortId = String(row._id).replace(/[^a-zA-Z0-9]/g, '').slice(-6).toLowerCase();
          candidate = shortId ? `${base.slice(0, 170)}-${shortId}` : `${base}-2`;
          let counter = 2;
          while (usedSlugs.has(candidate)) {
            candidate = `${base.slice(0, 170)}-${counter++}`;
          }
        }
        usedSlugs.add(candidate);
        updates.push([candidate, row._id]);
      }

      for (let i = 0; i < updates.length; i += 200) {
        const chunk = updates.slice(i, i + 200);
        await Promise.all(
          chunk.map(([slug, id]) =>
            pool.query('UPDATE `products` SET `slug` = ? WHERE `_id` = ? AND (`slug` IS NULL OR `slug` = \'\')', [slug, id])
          )
        );
      }
      summary.productsUpdated = updates.length;
    }

    if (Company) {
      const [existingCompRows] = await pool.query('SELECT `_id`, `name`, `slug` FROM `companies`');
      const usedCompSlugs = new Set();
      for (const row of existingCompRows) {
        if (row.slug && String(row.slug).trim()) {
          usedCompSlugs.add(String(row.slug).trim().toLowerCase());
        }
      }

      for (const row of existingCompRows) {
        if (row.slug && String(row.slug).trim()) continue;
        const base = generateSlug(row.name) || 'company';
        let candidate = base;
        if (usedCompSlugs.has(candidate)) {
          const shortId = String(row._id).replace(/[^a-zA-Z0-9]/g, '').slice(-6).toLowerCase();
          candidate = shortId ? `${base.slice(0, 170)}-${shortId}` : `${base}-2`;
          let counter = 2;
          while (usedCompSlugs.has(candidate)) {
            candidate = `${base.slice(0, 170)}-${counter++}`;
          }
        }
        usedCompSlugs.add(candidate);
        await pool.query('UPDATE `companies` SET `slug` = ? WHERE `_id` = ? AND (`slug` IS NULL OR `slug` = \'\')', [candidate, row._id]);
        summary.companiesUpdated += 1;
      }
    }
  } catch (err) {
    console.warn('Slug backfill notice:', err.message);
  }

  return summary;
}

module.exports = {
  generateSlug,
  ensureUniqueSlug,
  backfillMissingSlugs,
};
