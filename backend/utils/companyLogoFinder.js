const fs = require('fs');
const path = require('path');

const CORPORATE_STOP_WORDS = new Set([
  'pvt',
  'private',
  'ltd',
  'limited',
  'llp',
  'inc',
  'corp',
  'corporation',
  'co',
  'company',
  'india',
  'indian',
  'pharma',
  'pharmaceutical',
  'pharmaceuticals',
  'pharmacia',
  'pharmatech',
  'healthcare',
  'health',
  'care',
  'lifesciences',
  'lifescience',
  'life',
  'sciences',
  'laboratories',
  'laboratory',
  'labs',
  'lab',
  'biotech',
  'biosciences',
  'formulations',
  'medicare',
  'remedies',
  'wellness',
  'consumer',
  'products',
  'supplies',
  'surgical',
  'orthotics',
  'enterprises',
  'distributors',
  'international',
  'global',
  'the',
  'and',
]);

const DIRECTORY_BLOCKLIST = [
  'facebook.com',
  'linkedin.com',
  'instagram.com',
  'twitter.com',
  'x.com',
  'youtube.com',
  'wikipedia.org',
  'justdial.com',
  'indiamart.com',
  'tradeindia.com',
  'zaubacorp.com',
  'tofler.in',
  '1mg.com',
  'pharmeasy.in',
  'netmeds.com',
  'apollo247.com',
  'practo.com',
  'ui-avatars.com',
];

function cleanTokens(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function getCoreTokens(name) {
  const all = cleanTokens(name);
  const core = all.filter((t) => t.length >= 3 && !CORPORATE_STOP_WORDS.has(t));
  return core.length > 0 ? core : all.filter((t) => t.length >= 2);
}

function isBlockedDomain(domain) {
  const d = String(domain || '').toLowerCase();
  return DIRECTORY_BLOCKLIST.some((bad) => d === bad || d.endsWith(`.${bad}`));
}

function extractDomain(urlOrDomain) {
  if (!urlOrDomain) return '';
  try {
    const raw = String(urlOrDomain).trim();
    const withProto = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    const u = new URL(withProto);
    return u.hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return '';
  }
}

function findVerifiedLocalLogo(companyName) {
  const logosDir = path.join(__dirname, '..', '..', 'frontend', 'public', 'logos');
  if (!fs.existsSync(logosDir)) return '';

  const files = fs.readdirSync(logosDir).filter((f) => /\.(png|jpe?g|webp|svg)$/i.test(f));
  const segments = String(companyName || '')
    .split(/[/|,]/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (segments.length === 0) return '';

  for (const seg of [companyName, ...segments]) {
    const segTokens = cleanTokens(seg);
    const segCore = getCoreTokens(seg);
    if (segCore.length === 0) continue;

    for (const file of files) {
      const base = file.replace(/\.[^.]+$/, '');
      const fileTokens = cleanTokens(base);
      const fileCore = getCoreTokens(base);

      // Exact slug match on full or core tokens
      if (segTokens.join('-') === fileTokens.join('-')) {
        return `/logos/${file}`;
      }
      if (fileCore.length > 0 && segCore.length > 0) {
        const allFileCoreInSeg = fileCore.every((ft) => segCore.includes(ft));
        const allSegCoreInFile = segCore.every((st) => fileCore.includes(st));
        if (allFileCoreInSeg && allSegCoreInFile) {
          return `/logos/${file}`;
        }
        // Single distinctive brand token match (e.g. "Sanofi India" -> "sanofi.png", "Sun Pharma" -> "sun-pharma.png")
        if (fileCore.length === 1 && segCore.includes(fileCore[0]) && fileCore[0].length >= 3) {
          return `/logos/${file}`;
        }
      }
    }
  }
  return '';
}

async function validateImageUrl(url, minBytes = 1500) {
  if (!url || !/^https?:\/\//i.test(url)) return false;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; NiyanshPharmaBot/1.0)',
        Accept: 'image/*,*/*;q=0.8',
      },
    });
    clearTimeout(timer);
    if (!res.ok) return false;
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.startsWith('image/')) return false;
    const buf = await res.arrayBuffer();
    return buf.byteLength >= minBytes;
  } catch {
    return false;
  }
}

function isStrictCompanyMatch(targetName, candidateName, candidateDomain) {
  if (!candidateDomain || isBlockedDomain(candidateDomain)) return false;
  const targetCore = getCoreTokens(targetName);
  if (targetCore.length === 0) return false;

  const candTokens = new Set(cleanTokens(candidateName));
  const domainFlat = candidateDomain.replace(/[^a-z0-9]/g, '');

  // Every core distinctive token of target company MUST appear in candidate name or domain,
  // OR for abbreviated official domains (e.g. Nectar Lifesciences -> neclife.com), candidateName matches all core tokens.
  const allInNameOrDomain = targetCore.every(
    (tok) => candTokens.has(tok) || domainFlat.includes(tok)
  );
  if (allInNameOrDomain) return true;

  const candCore = getCoreTokens(candidateName);
  return candCore.length > 0 && targetCore.every((tok) => candTokens.has(tok));
}

async function discoverOfficialWebsiteViaClearbit(companyName) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const url = `https://autocomplete.clearbit.com/v1/companies/suggest?query=${encodeURIComponent(companyName)}`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const list = await res.json();
    if (!Array.isArray(list)) return null;

    for (const item of list) {
      if (isStrictCompanyMatch(companyName, item.name || '', item.domain || '')) {
        return {
          domain: item.domain.toLowerCase(),
          logo: item.logo || `https://logo.clearbit.com/${item.domain.toLowerCase()}`,
        };
      }
    }
    return null;
  } catch {
    return null;
  }
}

async function extractLogoFromOfficialSite(domain) {
  if (!domain || isBlockedDomain(domain)) return '';
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    const res = await fetch(`https://${domain}`, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    clearTimeout(timer);
    if (!res.ok) return '';
    const html = await res.text();
    const candidates = [];

    const iconMatches = html.matchAll(
      /<link[^>]+rel=["'][^"']*(?:apple-touch-icon|icon|shortcut icon)[^"']*["'][^>]*>/gi
    );
    for (const m of iconMatches) {
      const hrefMatch = m[0].match(/href=["']([^"']+)["']/i);
      if (hrefMatch?.[1]) candidates.push(hrefMatch[1]);
    }

    const ogMatch = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
    if (ogMatch?.[1]) candidates.push(ogMatch[1]);

    const imgLogoMatches = html.matchAll(/<img[^>]+src=["']([^"']*logo[^"']*)["'][^>]*>/gi);
    for (const im of imgLogoMatches) {
      if (im[1] && !im[1].startsWith('data:')) candidates.push(im[1]);
    }

    for (const rawHref of candidates) {
      try {
        const resolved = new URL(rawHref, `https://${domain}`).href;
        if (await validateImageUrl(resolved, 1500)) {
          return resolved;
        }
      } catch {
        // skip invalid URL
      }
    }
    return '';
  } catch {
    return '';
  }
}

/**
 * Strictly finds a verified logo for a pharmaceutical company.
 * NEVER returns a wrong or unverified company's logo.
 */
async function findVerifiedCompanyLogo({ name, websiteUrl = '' }) {
  const cleanName = String(name || '').trim();
  if (!cleanName) {
    return { logoUrl: '', websiteUrl: websiteUrl || '', source: 'none', verified: false };
  }

  // 1. Check verified local brand logos first
  const localLogo = findVerifiedLocalLogo(cleanName);
  if (localLogo) {
    return {
      logoUrl: localLogo,
      websiteUrl: websiteUrl || '',
      source: 'verified-local',
      verified: true,
    };
  }

  // 2. Determine verified official domain (from Admin websiteUrl OR strict Clearbit match)
  let domain = extractDomain(websiteUrl);
  let clearbitLogoCandidate = '';
  let discoveredWebsite = websiteUrl ? String(websiteUrl).trim() : '';

  if (!domain) {
    const segments = cleanName.split(/[/|,]/).map((s) => s.trim()).filter(Boolean);
    for (const q of [cleanName, ...segments]) {
      const match = await discoverOfficialWebsiteViaClearbit(q);
      if (match) {
        domain = match.domain;
        clearbitLogoCandidate = match.logo;
        discoveredWebsite = discoveredWebsite || `https://${domain}`;
        break;
      }
    }
  }

  if (!domain || isBlockedDomain(domain)) {
    return { logoUrl: '', websiteUrl: discoveredWebsite, source: 'none', verified: false };
  }

  // 3. Validate Clearbit logo for the verified domain
  const clearbitUrl = clearbitLogoCandidate || `https://logo.clearbit.com/${domain}`;
  if (await validateImageUrl(clearbitUrl, 1500)) {
    return {
      logoUrl: clearbitUrl,
      websiteUrl: discoveredWebsite || `https://${domain}`,
      source: 'verified-clearbit',
      verified: true,
    };
  }

  // 4. Try official site's apple-touch-icon / favicon / og:image
  const siteLogo = await extractLogoFromOfficialSite(domain);
  if (siteLogo) {
    return {
      logoUrl: siteLogo,
      websiteUrl: discoveredWebsite || `https://${domain}`,
      source: 'verified-official-site',
      verified: true,
    };
  }

  // 5. DuckDuckGo IP3 icon ONLY for verified official domain & status 200 & image/* & >= 900 bytes
  const ddgIcon = `https://icons.duckduckgo.com/ip3/${encodeURIComponent(domain)}.ico`;
  if (await validateImageUrl(ddgIcon, 900)) {
    return {
      logoUrl: ddgIcon,
      websiteUrl: discoveredWebsite || `https://${domain}`,
      source: 'verified-domain-icon',
      verified: true,
    };
  }

  // 6. High-res Google Favicon V2 ONLY for verified official domain & > 1200 bytes (skips generic default globe)
  const gFaviconV2 = `https://t2.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=${encodeURIComponent(`https://${domain}`)}&size=128`;
  if (await validateImageUrl(gFaviconV2, 1200)) {
    return {
      logoUrl: gFaviconV2,
      websiteUrl: discoveredWebsite || `https://${domain}`,
      source: 'verified-domain-favicon',
      verified: true,
    };
  }

  // 6. Strict fallback: NEVER return an unverified or wrong logo
  return {
    logoUrl: '',
    websiteUrl: discoveredWebsite,
    source: 'none',
    verified: false,
  };
}

module.exports = {
  findVerifiedCompanyLogo,
  findVerifiedLocalLogo,
  isStrictCompanyMatch,
};
