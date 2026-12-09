const BANNERS_CACHE_KEY = 'niyansh_banners_cache_v1';
const HOME_CONTENT_CACHE_KEY = 'niyansh_home_content_cache_v1';

export const DEFAULT_HERO_BG =
  'https://images.unsplash.com/photo-1576086213369-97a306d36557?auto=format&fit=crop&w=1600&q=80';

export const DEFAULT_ABOUT_HERO_BG =
  'https://images.unsplash.com/photo-1587854692152-cbe660dbde88?auto=format&fit=crop&w=1600&q=80';

export const DEFAULT_HERO_SLIDES = [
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

export function getCachedBanners() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(BANNERS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function setCachedBanners(banners) {
  if (typeof window === 'undefined' || !banners || typeof banners !== 'object') return;
  try {
    localStorage.setItem(
      BANNERS_CACHE_KEY,
      JSON.stringify({ ...banners, cachedAt: Date.now() })
    );
  } catch {
    // Fallback: if storage quota exceeded due to large base64 slides, cache everything except oversized base64
    try {
      const compactSlides = Array.isArray(banners.heroSlides)
        ? banners.heroSlides.filter((s) => !String(s?.image || '').startsWith('data:') || String(s.image).length < 400000)
        : undefined;
      localStorage.setItem(
        BANNERS_CACHE_KEY,
        JSON.stringify({ ...banners, heroSlides: compactSlides, cachedAt: Date.now() })
      );
    } catch (_) {}
  }
}

export function getCachedHomeContent() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(HOME_CONTENT_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function setCachedHomeContent(content) {
  if (typeof window === 'undefined' || !content || typeof content !== 'object') return;
  try {
    const existing = getCachedHomeContent() || {};
    const merged = { ...existing };
    Object.keys(content).forEach((k) => {
      if (content[k] !== undefined) {
        merged[k] = content[k];
      }
    });
    merged.cachedAt = Date.now();
    localStorage.setItem(HOME_CONTENT_CACHE_KEY, JSON.stringify(merged));
  } catch (_) {}
}
