import { useEffect } from 'react';

const SITE_ORIGIN = 'https://niyanshpharma.com';
const DEFAULT_TITLE = 'Niyansh Pharma - Wholesale Pharmaceutical Distributor | Gujarat';
const DEFAULT_DESCRIPTION =
  'Niyansh Pharma is a leading pharmaceutical wholesale distributor in Rajkot, Gujarat. Distributing genuine WHO-GMP medicines, OTC products, critical care injectables, and surgical medical supplies across Gujarat with fast dispatch.';
const DEFAULT_IMAGE = `${SITE_ORIGIN}/logo.jpg`;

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
  '/security-check',
];

function isPrivateNoindexRoute(cleanPath) {
  return NOINDEX_PREFIXES.some((prefix) => cleanPath === prefix || cleanPath.startsWith(`${prefix}/`));
}

function setMetaTag(attrName, attrValue, content) {
  if (typeof document === 'undefined' || !content) return;
  let el = document.head.querySelector(`meta[${attrName}="${attrValue}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function setLinkTag(rel, href, extraAttrs = {}) {
  if (typeof document === 'undefined' || !href) return;
  const selectorParts = [`link[rel="${rel}"]`];
  Object.entries(extraAttrs).forEach(([k, v]) => {
    selectorParts.push(`[${k}="${v}"]`);
  });
  let el = document.head.querySelector(selectorParts.join(''));
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    Object.entries(extraAttrs).forEach(([k, v]) => el.setAttribute(k, v));
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

function toAbsoluteUrl(urlOrPath) {
  if (!urlOrPath) return DEFAULT_IMAGE;
  if (/^https?:\/\//i.test(urlOrPath)) return urlOrPath;
  const normalized = urlOrPath.startsWith('/') ? urlOrPath : `/${urlOrPath}`;
  return `${SITE_ORIGIN}${normalized}`;
}

/**
 * Updates per-route SEO metadata (title, description, canonical, hreflang,
 * robots, Open Graph, Twitter cards, and optional page-level JSON-LD).
 */
export function usePageSeo({
  title,
  description,
  path,
  image,
  type = 'website',
  noindex = false,
  jsonLd = null,
} = {}) {
  const serializedJsonLd = jsonLd ? JSON.stringify(jsonLd) : '';

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;

    const finalTitle = (title && String(title).trim()) || DEFAULT_TITLE;
    const finalDescription = (description && String(description).trim()) || DEFAULT_DESCRIPTION;
    const rawPath = path || (typeof window !== 'undefined' ? window.location.pathname : '/');
    const cleanPath = rawPath === '/' ? '/' : rawPath.replace(/\/+$/, '');
    const canonicalUrl = `${SITE_ORIGIN}${cleanPath}`;
    const finalImage = toAbsoluteUrl(image || DEFAULT_IMAGE);
    const effectiveNoindex = isPrivateNoindexRoute(cleanPath) && Boolean(noindex);

    document.title = finalTitle;
    setMetaTag('name', 'title', finalTitle);
    setMetaTag('name', 'description', finalDescription);
    setMetaTag('name', 'robots', effectiveNoindex ? 'noindex, nofollow' : 'index, follow');

    // Canonical & hreflang alternates for current route
    setLinkTag('canonical', canonicalUrl);
    if (!effectiveNoindex) {
      setLinkTag('alternate', canonicalUrl, { hreflang: 'en' });
      setLinkTag('alternate', `${canonicalUrl}?lang=gu`, { hreflang: 'gu' });
      setLinkTag('alternate', `${canonicalUrl}?lang=hi`, { hreflang: 'hi' });
      setLinkTag('alternate', canonicalUrl, { hreflang: 'x-default' });
    }

    // Open Graph
    setMetaTag('property', 'og:type', type);
    setMetaTag('property', 'og:url', canonicalUrl);
    setMetaTag('property', 'og:title', finalTitle);
    setMetaTag('property', 'og:description', finalDescription);
    setMetaTag('property', 'og:image', finalImage);

    // Twitter
    setMetaTag('name', 'twitter:card', 'summary_large_image');
    setMetaTag('name', 'twitter:title', finalTitle);
    setMetaTag('name', 'twitter:description', finalDescription);
    setMetaTag('name', 'twitter:image', finalImage);

    // Optional page-scoped JSON-LD (e.g., Product, BreadcrumbList, Brand)
    const scriptId = 'np-page-jsonld';
    let jsonLdScript = document.getElementById(scriptId);
    if (serializedJsonLd) {
      if (!jsonLdScript) {
        jsonLdScript = document.createElement('script');
        jsonLdScript.id = scriptId;
        jsonLdScript.type = 'application/ld+json';
        document.head.appendChild(jsonLdScript);
      }
      jsonLdScript.textContent = serializedJsonLd;
    } else if (jsonLdScript) {
      jsonLdScript.remove();
    }

    return () => {
      const activeScript = document.getElementById(scriptId);
      if (activeScript) activeScript.remove();
    };
  }, [title, description, path, image, type, noindex, serializedJsonLd]);
}

export default usePageSeo;
