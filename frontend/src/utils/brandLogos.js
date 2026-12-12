const LOCAL_BRAND_LOGOS = {
  abbott: '/logos/abbott.png',
  ajanta: '/logos/ajanta-pharma.png',
  alembic: '/logos/alembic-pharmaceuticals.png',
  alkem: '/logos/alkem-laboratories.png',
  bayer: '/logos/bayer.png',
  bd: '/logos/becton-dickinson.png',
  'becton dickinson': '/logos/becton-dickinson.png',
  cadila: '/logos/cadila-pharmaceuticals.png',
  cipla: '/logos/cipla.png',
  'dr reddys': '/logos/dr-reddys.png',
  'dr reddy': '/logos/dr-reddys.png',
  fdc: '/logos/fdc-limited.png',
  glenmark: '/logos/glenmark-pharmaceuticals.png',
  himalaya: '/logos/himalaya-wellness.png',
  intas: '/logos/intas-pharmaceuticals.png',
  ipca: '/logos/ipca-laboratories.png',
  laborate: '/logos/laborate-pharmaceuticals.png',
  leeford: '/logos/leeford-healthcare.png',
  lupin: '/logos/lupin.png',
  mankind: '/logos/mankind-pharma.png',
  'micro labs': '/logos/micro-labs.jpg',
  morepen: '/logos/morepen-laboratories.png',
  'dr morepen': '/logos/morepen-laboratories.png',
  reckitt: '/logos/reckitt-benckiser.png',
  sanofi: '/logos/sanofi.png',
  steris: '/logos/steris-healthcare.png',
  sun: '/logos/sun-pharma.png',
  'sun pharma': '/logos/sun-pharma.png',
  torrent: '/logos/torrent-pharmaceuticals.png',
  vissco: '/logos/vissco-rehabilitation.png',
  wipro: '/logos/wipro-consumer-care.png',
  zydus: '/logos/zydus-lifesciences.png',
};

const STOP_WORDS = new Set([
  'pvt',
  'private',
  'ltd',
  'limited',
  'llp',
  'inc',
  'corp',
  'co',
  'company',
  'india',
  'pharma',
  'pharmaceutical',
  'pharmaceuticals',
  'healthcare',
  'lifesciences',
  'laboratories',
  'labs',
  'wellness',
  'consumer',
  'care',
  'rehabilitation',
]);

function normalizeBrandTokens(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

export function resolveVerifiedBrandLogo(brandName, companyLogoMap = {}) {
  const raw = String(brandName || '').trim();
  if (!raw) return '';
  const lower = raw.toLowerCase();

  // 1. Check live /api/companies verified logoUrl map first
  if (companyLogoMap[lower] && !companyLogoMap[lower].includes('ui-avatars.com')) {
    return companyLogoMap[lower];
  }

  // 2. Check exact/core local brand logos
  const segments = raw.split(/[/|,]/).map((s) => s.trim()).filter(Boolean);
  for (const seg of [raw, ...segments]) {
    const tokens = normalizeBrandTokens(seg);
    const fullKey = tokens.join(' ');
    if (LOCAL_BRAND_LOGOS[fullKey]) return LOCAL_BRAND_LOGOS[fullKey];

    const core = tokens.filter((t) => !STOP_WORDS.has(t));
    const coreKey = core.join(' ');
    if (LOCAL_BRAND_LOGOS[coreKey]) return LOCAL_BRAND_LOGOS[coreKey];

    for (const tok of core) {
      if (tok.length >= 3 && LOCAL_BRAND_LOGOS[tok]) {
        return LOCAL_BRAND_LOGOS[tok];
      }
    }
  }

  return '';
}
