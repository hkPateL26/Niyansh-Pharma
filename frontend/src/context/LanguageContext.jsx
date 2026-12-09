import React, { createContext, useContext, useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { Globe, Check, ChevronDown } from 'lucide-react';
import enCommon from '../locales/en/common.json';
import {
  formatCurrency as intlFormatCurrency,
  formatNumber as intlFormatNumber,
  formatDate as intlFormatDate,
  formatDateTime as intlFormatDateTime,
  formatTime as intlFormatTime,
} from '../utils/formatters';

export const LOCALE_VERSION = '2026-12-09.1';
const STORAGE_KEY = 'niyansh_lang';
const LEGACY_STORAGE_KEY = 'niyansh_language';
const VALID_LANGS = ['en', 'gu', 'hi'];

export const supportedLanguages = [
  { code: 'en', label: 'English', native: 'English', ogLocale: 'en_IN', flag: '' },
  { code: 'gu', label: 'Gujarati', native: 'ગુજરાતી', ogLocale: 'gu_IN', flag: '' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी', ogLocale: 'hi_IN', flag: '' },
];

const NAMESPACE_LOADERS = {
  en: {
    common: () => Promise.resolve({ default: enCommon }),
    home: () => import('../locales/en/home.json'),
    products: () => import('../locales/en/products.json'),
    pages: () => import('../locales/en/pages.json'),
    b2b: () => import('../locales/en/b2b.json'),
    admin: () => import('../locales/en/admin.json'),
  },
  gu: {
    common: () => import('../locales/gu/common.json'),
    home: () => import('../locales/gu/home.json'),
    products: () => import('../locales/gu/products.json'),
    pages: () => import('../locales/gu/pages.json'),
    b2b: () => import('../locales/gu/b2b.json'),
    admin: () => import('../locales/gu/admin.json'),
  },
  hi: {
    common: () => import('../locales/hi/common.json'),
    home: () => import('../locales/hi/home.json'),
    products: () => import('../locales/hi/products.json'),
    pages: () => import('../locales/hi/pages.json'),
    b2b: () => import('../locales/hi/b2b.json'),
    admin: () => import('../locales/hi/admin.json'),
  },
};

// In-memory cache: loadedLocales[lang][section] = data
const loadedLocales = {
  en: { ...enCommon },
  gu: {},
  hi: {},
};
const loadedFlags = {
  en: new Set(['common']),
  gu: new Set(),
  hi: new Set(),
};
const inflightLoads = new Map();
const warnedMissingKeys = new Set();

function getInitialLanguage() {
  try {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const urlLang = params.get('lang');
      if (VALID_LANGS.includes(urlLang)) {
        localStorage.setItem(STORAGE_KEY, urlLang);
        return urlLang;
      }
      const saved = localStorage.getItem(STORAGE_KEY);
      if (VALID_LANGS.includes(saved)) return saved;
      const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (VALID_LANGS.includes(legacy)) {
        localStorage.setItem(STORAGE_KEY, legacy);
        return legacy;
      }
    }
  } catch (_) {}
  return 'en';
}

function getNamespacesForPath(pathname) {
  const p = String(pathname || '/').toLowerCase();
  if (p.startsWith('/admin')) return ['common', 'admin', 'b2b', 'products'];
  if (
    p.startsWith('/quick-order') ||
    p.startsWith('/cart') ||
    p.startsWith('/checkout') ||
    p.startsWith('/order-confirmation') ||
    p.startsWith('/dashboard') ||
    p.startsWith('/ledger')
  ) {
    return ['common', 'b2b', 'products', 'home', 'pages'];
  }
  if (p.startsWith('/products') || p.startsWith('/our-products') || p.startsWith('/companies')) {
    return ['common', 'products', 'home', 'pages'];
  }
  if (
    p.startsWith('/about') ||
    p.startsWith('/contact') ||
    p.startsWith('/career') ||
    p.startsWith('/partner') ||
    p.startsWith('/supplier') ||
    p.startsWith('/manufacturing') ||
    p.startsWith('/news')
  ) {
    return ['common', 'pages', 'home', 'products'];
  }
  return ['common', 'home', 'products', 'pages', 'b2b'];
}

function deepMerge(target, source) {
  if (!source || typeof source !== 'object') return target;
  for (const key of Object.keys(source)) {
    const val = source[key];
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      if (!target[key] || typeof target[key] !== 'object' || Array.isArray(target[key])) {
        target[key] = {};
      }
      deepMerge(target[key], val);
    } else {
      target[key] = val;
    }
  }
  return target;
}

async function loadNamespace(lang, ns) {
  if (!VALID_LANGS.includes(lang)) return;
  if (loadedFlags[lang].has(ns)) return;
  const cacheKey = `${lang}:${ns}`;
  if (inflightLoads.has(cacheKey)) {
    return inflightLoads.get(cacheKey);
  }
  const loader = NAMESPACE_LOADERS[lang]?.[ns];
  if (!loader) return;

  const promise = loader()
    .then((mod) => {
      const data = mod?.default || mod || {};
      deepMerge(loadedLocales[lang], data);
      loadedFlags[lang].add(ns);
    })
    .catch((err) => {
      if (import.meta.env.DEV) {
        console.warn(`[i18n] Failed to load locale "${lang}/${ns}":`, err);
      }
    })
    .finally(() => {
      inflightLoads.delete(cacheKey);
    });

  inflightLoads.set(cacheKey, promise);
  return promise;
}

async function ensureNamespaces(lang, namespaces) {
  const tasks = namespaces.map((ns) => loadNamespace(lang, ns));
  if (lang !== 'en') {
    namespaces.forEach((ns) => tasks.push(loadNamespace('en', ns)));
  }
  await Promise.all(tasks);
}

function ensureConditionalFont(lang) {
  if (typeof document === 'undefined') return;
  if (lang !== 'gu' && lang !== 'hi') return;
  const id = `np-font-${lang}`;
  if (document.getElementById(id)) return;
  const family =
    lang === 'gu'
      ? 'Noto+Sans+Gujarati:wght@400;500;600;700;800'
      : 'Noto+Sans+Devanagari:wght@400;500;600;700;800';
  const link = document.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${family}&display=swap`;
  document.head.appendChild(link);
}

function syncSeoTags(lang, pathname) {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  const langObj = supportedLanguages.find((l) => l.code === lang) || supportedLanguages[0];
  document.documentElement.lang = lang;
  document.documentElement.setAttribute('lang', lang);
  document.documentElement.setAttribute('dir', 'ltr');

  // Update og:locale
  const ogLocale = document.querySelector('meta[property="og:locale"]');
  if (ogLocale) {
    ogLocale.setAttribute('content', langObj.ogLocale);
  }

  // Update canonical and hreflang alternates for current route
  const baseOrigin =
    window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
      ? 'https://niyanshpharma.com'
      : window.location.origin;
  const cleanPath = pathname || '/';
  const canonicalHref = lang === 'en' ? `${baseOrigin}${cleanPath}` : `${baseOrigin}${cleanPath}?lang=${lang}`;

  const canonicalEl = document.querySelector('link[rel="canonical"]');
  if (canonicalEl) canonicalEl.setAttribute('href', canonicalHref);

  const hreflangMap = {
    en: `${baseOrigin}${cleanPath}`,
    gu: `${baseOrigin}${cleanPath}?lang=gu`,
    hi: `${baseOrigin}${cleanPath}?lang=hi`,
    'x-default': `${baseOrigin}${cleanPath}`,
  };
  Object.entries(hreflangMap).forEach(([hl, href]) => {
    const el = document.querySelector(`link[rel="alternate"][hreflang="${hl}"]`);
    if (el) el.setAttribute('href', href);
  });

  // Update document.title and meta description per route + language
  const dict = loadedLocales[lang] || {};
  const enDict = loadedLocales.en || {};
  const seo = dict.seo || enDict.seo || {};

  let routeKey = 'default';
  const p = cleanPath.toLowerCase();
  if (p.startsWith('/products') || p.startsWith('/our-products')) routeKey = 'products';
  else if (p.startsWith('/companies')) routeKey = 'companies';
  else if (p.startsWith('/about')) routeKey = 'about';
  else if (p.startsWith('/contact')) routeKey = 'contact';
  else if (p.startsWith('/quick-order')) routeKey = 'quickOrder';
  else if (p.startsWith('/dashboard')) routeKey = 'dashboard';
  else if (p.startsWith('/ledger')) routeKey = 'ledger';
  else if (p.startsWith('/cart')) routeKey = 'cart';
  else if (p.startsWith('/checkout')) routeKey = 'checkout';
  else if (p.startsWith('/admin')) routeKey = 'admin';
  else if (p.startsWith('/news')) routeKey = 'news';
  else if (p.startsWith('/career')) routeKey = 'career';
  else if (p.startsWith('/partner')) routeKey = 'partner';
  else if (p.startsWith('/supplier')) routeKey = 'supplier';
  else if (p.startsWith('/manufacturing')) routeKey = 'manufacturing';

  const titleCandidate = seo[`${routeKey}Title`] || seo.defaultTitle || enDict.seo?.defaultTitle;
  const descCandidate = seo[`${routeKey}Desc`] || seo.defaultDesc || enDict.seo?.defaultDesc;

  if (titleCandidate && !p.startsWith('/products/')) {
    document.title = titleCandidate;
  }
  const metaDesc = document.querySelector('meta[name="description"]');
  if (metaDesc && descCandidate) {
    metaDesc.setAttribute('content', descCandidate);
  }
}

function resolveDotPath(obj, pathStr) {
  const keys = String(pathStr).split('.');
  let value = obj;
  for (const key of keys) {
    if (value && typeof value === 'object' && key in value) {
      value = value[key];
    } else {
      return undefined;
    }
  }
  return value;
}

const LanguageContext = createContext();

export function LanguageProvider({ children }) {
  const location = useLocation();
  const initialLang = getInitialLanguage();

  const [language, setLanguageState] = useState(initialLang);
  const [, setLocaleTick] = useState(0);
  const [isReady, setIsReady] = useState(() => initialLang === 'en');

  // Sync SEO tags synchronously in the same tick when locale is already cached
  useLayoutEffect(() => {
    if (loadedFlags[language]?.has('common')) {
      syncSeoTags(language, location.pathname);
    }
  }, [language, location.pathname]);

  // Load required namespaces for active language and route without flashing raw keys
  useEffect(() => {
    let cancelled = false;
    const needed = getNamespacesForPath(location.pathname);
    ensureNamespaces(language, needed).then(() => {
      if (cancelled) return;
      ensureConditionalFont(language);
      syncSeoTags(language, location.pathname);
      setIsReady(true);
      setLocaleTick((v) => v + 1);
    });
    return () => {
      cancelled = true;
    };
  }, [language, location.pathname]);

  const setLanguage = useCallback(
    async (nextLang) => {
      if (!VALID_LANGS.includes(nextLang)) return;
      const needed = getNamespacesForPath(location.pathname);
      // Preload target language namespaces BEFORE switching active state to avoid flicker
      await ensureNamespaces(nextLang, needed);
      ensureConditionalFont(nextLang);

      try {
        localStorage.setItem(STORAGE_KEY, nextLang);
        localStorage.setItem(LEGACY_STORAGE_KEY, nextLang);
      } catch (e) {
        console.error('Error saving language preference:', e);
      }

      // Sync ?lang= query param cleanly without full reload
      try {
        const url = new URL(window.location.href);
        if (nextLang === 'en') {
          url.searchParams.delete('lang');
        } else {
          url.searchParams.set('lang', nextLang);
        }
        window.history.replaceState(window.history.state, '', url.toString());
      } catch (_) {}

      setLanguageState(nextLang);
      syncSeoTags(nextLang, location.pathname);
    },
    [location.pathname]
  );

  // Translation helper with pluralization (Intl.PluralRules), {{x}} & {x} interpolation, and dev missing-key warnings
  const t = useCallback(
    (path, paramsOrFallback = {}, maybeParams = null) => {
      if (!path) return '';
      const fallback =
        typeof paramsOrFallback === 'string'
          ? paramsOrFallback
          : typeof maybeParams === 'string'
            ? maybeParams
            : '';
      const params =
        typeof paramsOrFallback === 'object' && paramsOrFallback !== null
          ? paramsOrFallback
          : maybeParams && typeof maybeParams === 'object'
            ? maybeParams
            : {};

      const candidateKeys = [];
      if (typeof params.count === 'number') {
        try {
          const rule = new Intl.PluralRules(language).select(params.count);
          candidateKeys.push(`${path}_${rule}`);
          if (rule !== 'other') candidateKeys.push(`${path}_other`);
        } catch (_) {}
      }
      candidateKeys.push(String(path));

      let value;
      for (const candidate of candidateKeys) {
        value = resolveDotPath(loadedLocales[language], candidate);
        if (value !== undefined) break;
        if (loadedLocales[language]?.phrases && candidate in loadedLocales[language].phrases) {
          value = loadedLocales[language].phrases[candidate];
          break;
        }
      }

      if (value === undefined && language !== 'en') {
        for (const candidate of candidateKeys) {
          value = resolveDotPath(loadedLocales.en, candidate);
          if (value !== undefined) break;
          if (loadedLocales.en?.phrases && candidate in loadedLocales.en.phrases) {
            value = loadedLocales.en.phrases[candidate];
            break;
          }
        }
      }

      if (value === undefined) {
        if (import.meta.env.DEV && !fallback) {
          const warnKey = `${language}:${path}`;
          if (!warnedMissingKeys.has(warnKey)) {
            warnedMissingKeys.add(warnKey);
            console.warn(`[i18n] Missing translation key "${path}" for language "${language}"`);
          }
        }
        value = fallback || path;
      }

      if (typeof value === 'string' && Object.keys(params).length > 0) {
        return value
          .replace(/\{\{(\w+)\}\}/g, (_, k) => (params[k] !== undefined ? params[k] : `{{${k}}}`))
          .replace(/\{(\w+)\}/g, (_, k) => (params[k] !== undefined ? params[k] : `{${k}}`));
      }

      return value;
    },
    [language]
  );

  const lookupDict = useCallback(
    (section, rawValue, fallbackPrefix) => {
      if (!rawValue) return '';
      const cleanVal = String(rawValue).trim();
      if (!cleanVal) return '';
      const normalized = cleanVal.toLowerCase();

      const findInDict = (dict) => {
        if (!dict || typeof dict !== 'object') return null;
        if (Object.prototype.hasOwnProperty.call(dict, cleanVal)) return dict[cleanVal];
        const matchedKey = Object.keys(dict).find((k) => k.toLowerCase() === normalized);
        return matchedKey ? dict[matchedKey] : null;
      };

      const localized = findInDict(loadedLocales[language]?.[section]);
      if (localized) return localized;

      const english = findInDict(loadedLocales.en?.[section]);
      if (english) return english;

      return fallbackPrefix ? t(`${fallbackPrefix}.${cleanVal}`, cleanVal) : cleanVal;
    },
    [language, t]
  );

  const translateCategory = useCallback((cat) => lookupDict('categoriesList', cat, 'categories'), [lookupDict]);
  const translateDosageForm = useCallback((form) => lookupDict('dosageForms', form, 'dosageForms'), [lookupDict]);
  const translateStatus = useCallback((status) => lookupDict('orderStatus', status, 'orderStatus'), [lookupDict]);
  const translatePaymentStatus = useCallback((status) => lookupDict('paymentStatus', status, 'paymentStatus'), [lookupDict]);

  const formatCurrency = useCallback((amount, opts) => intlFormatCurrency(amount, language, opts), [language]);
  const formatNumber = useCallback((num, opts) => intlFormatNumber(num, language, opts), [language]);
  const formatDate = useCallback((dateInput, opts) => intlFormatDate(dateInput, language, opts), [language]);
  const formatDateTime = useCallback((dateInput, opts) => intlFormatDateTime(dateInput, language, opts), [language]);
  const formatTime = useCallback((dateInput, opts) => intlFormatTime(dateInput, language, opts), [language]);

  const currentLangObj = supportedLanguages.find((l) => l.code === language) || supportedLanguages[0];

  if (!isReady) {
    return null;
  }

  return (
    <LanguageContext.Provider
      value={{
        language,
        setLanguage,
        t,
        translateCategory,
        translateDosageForm,
        translateStatus,
        translatePaymentStatus,
        formatCurrency,
        formatNumber,
        formatDate,
        formatDateTime,
        formatTime,
        supportedLanguages,
        currentLangObj,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
}

// Reusable Keyboard-Accessible Language Switcher Component
export function LanguageSelector({ variant = 'default' }) {
  const { language, setLanguage, supportedLanguages: langs, currentLangObj, t } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);
  const triggerRef = useRef(null);
  const optionRefs = useRef([]);

  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (isOpen) {
      const activeIdx = Math.max(0, langs.findIndex((l) => l.code === language));
      requestAnimationFrame(() => {
        optionRefs.current[activeIdx]?.focus();
      });
    }
  }, [isOpen, langs, language]);

  const handleMenuKeyDown = (e, idx) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
      triggerRef.current?.focus();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      optionRefs.current[(idx + 1) % langs.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      optionRefs.current[(idx - 1 + langs.length) % langs.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      optionRefs.current[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      optionRefs.current[langs.length - 1]?.focus();
    }
  };

  if (variant === 'segmented-full') {
    return (
      <div
        role="radiogroup"
        aria-label={t('nav.language', 'Language')}
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          backgroundColor: 'var(--bg-surface-alt, #f1f5f9)',
          padding: '4px',
          borderRadius: '12px',
          border: '1px solid var(--border-light, #e2e8f0)',
          gap: '4px',
          width: '100%',
          boxSizing: 'border-box',
        }}
      >
        {langs.map((lang) => {
          const isSelected = language === lang.code;
          return (
            <button
              key={lang.code}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => {
                setLanguage(lang.code);
                if (typeof window !== 'undefined' && window.triggerHaptic) {
                  window.triggerHaptic('selection');
                }
              }}
              style={{
                minHeight: '44px',
                padding: '8px 4px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: isSelected ? 'var(--primary-blue, #0c3d6c)' : 'transparent',
                color: isSelected ? '#ffffff' : 'var(--text-dark, #0f172a)',
                fontSize: '0.82rem',
                fontWeight: isSelected ? '800' : '600',
                cursor: 'pointer',
                transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
                textAlign: 'center',
                whiteSpace: 'nowrap',
                boxShadow: isSelected ? '0 2px 8px rgba(12, 61, 108, 0.25)' : 'none',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <span>{lang.native}</span>
            </button>
          );
        })}
      </div>
    );
  }

  if (variant === 'pill-buttons') {
    return (
      <div
        role="radiogroup"
        aria-label={t('nav.language', 'Language')}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          flexWrap: 'nowrap',
          backgroundColor: 'var(--bg-main, #f1f5f9)',
          padding: '3px',
          borderRadius: '8px',
          border: '1px solid var(--border-light, #e2e8f0)',
          gap: '3px',
        }}
      >
        {langs.map((lang) => (
          <button
            key={lang.code}
            type="button"
            role="radio"
            aria-checked={language === lang.code}
            onClick={() => {
              setLanguage(lang.code);
              if (typeof window !== 'undefined' && window.triggerHaptic) {
                window.triggerHaptic('selection');
              }
            }}
            style={{
              padding: '5px 10px',
              borderRadius: '6px',
              border: 'none',
              backgroundColor: language === lang.code ? 'var(--primary-blue, #0c3d6c)' : 'transparent',
              color: language === lang.code ? '#ffffff' : 'var(--text-medium, #475569)',
              fontSize: '0.78rem',
              fontWeight: language === lang.code ? '800' : '600',
              cursor: 'pointer',
              transition: 'background-color 0.16s cubic-bezier(0.16, 1, 0.3, 1), color 0.16s ease',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              whiteSpace: 'nowrap',
            }}
          >
            <span>{lang.native}</span>
          </button>
        ))}
      </div>
    );
  }

  return (
    <div ref={dropdownRef} style={{ position: 'relative', display: 'inline-block' }}>
      <button
        ref={triggerRef}
        type="button"
        className="lang-selector-btn"
        onClick={() => setIsOpen((prev) => !prev)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !isOpen) {
            e.preventDefault();
            setIsOpen(true);
          } else if (e.key === 'Escape' && isOpen) {
            e.preventDefault();
            setIsOpen(false);
          }
        }}
        aria-label={t('nav.changeLanguage', 'Change website language')}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        style={{
          height: '36px',
          boxSizing: 'border-box',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          padding: '0 11px',
          borderRadius: '8px',
          border: '1.5px solid var(--border-light, #e2e8f0)',
          backgroundColor: 'var(--bg-card, #ffffff)',
          color: 'var(--text-dark, #0f172a)',
          fontSize: '0.8rem',
          fontWeight: '700',
          cursor: 'pointer',
          transition: 'border-color 0.16s ease, background-color 0.16s ease',
          boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
          whiteSpace: 'nowrap',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.borderColor = 'var(--primary-blue, #0c3d6c)';
        }}
        onMouseLeave={(e) => {
          if (!isOpen) e.currentTarget.style.borderColor = 'var(--border-light, #e2e8f0)';
        }}
      >
        <Globe size={15} color="var(--primary-blue, #0c3d6c)" style={{ flexShrink: 0 }} />
        <span className="lang-label-full">{currentLangObj.native}</span>
        <span className="lang-label-compact">{currentLangObj.code.toUpperCase()}</span>
        <ChevronDown
          size={13}
          style={{
            transform: isOpen ? 'rotate(180deg)' : 'none',
            transition: 'transform 0.2s ease',
            flexShrink: 0,
          }}
        />
      </button>

      {isOpen && (
        <div
          role="menu"
          aria-label={t('nav.selectLanguage', 'Select Language')}
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            right: 0,
            backgroundColor: 'var(--bg-card, #ffffff)',
            borderRadius: '12px',
            boxShadow: '0 12px 30px -5px rgba(0, 0, 0, 0.15)',
            border: '1px solid var(--border-light, #e2e8f0)',
            padding: '6px',
            minWidth: '165px',
            zIndex: 1200,
            animation: 'fadeIn 0.15s ease-out',
          }}
        >
          <div
            style={{
              padding: '6px 10px 6px',
              fontSize: '0.72rem',
              fontWeight: '800',
              color: 'var(--text-muted, #94a3b8)',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
            }}
          >
            {t('nav.selectLanguage', 'Select Language')}
          </div>
          {langs.map((lang, idx) => {
            const isSelected = language === lang.code;
            return (
              <button
                key={lang.code}
                ref={(el) => {
                  optionRefs.current[idx] = el;
                }}
                type="button"
                role="menuitemradio"
                aria-checked={isSelected}
                onKeyDown={(e) => handleMenuKeyDown(e, idx)}
                onClick={() => {
                  setLanguage(lang.code);
                  setIsOpen(false);
                  triggerRef.current?.focus();
                }}
                style={{
                  width: '100%',
                  minHeight: '44px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '9px 12px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: isSelected ? 'var(--primary-light, #eff6ff)' : 'transparent',
                  color: isSelected ? 'var(--primary-blue, #0c3d6c)' : 'var(--text-dark, #0f172a)',
                  fontSize: '0.88rem',
                  fontWeight: isSelected ? '800' : '600',
                  cursor: 'pointer',
                  textAlign: 'left',
                  transition: 'background-color 0.15s ease',
                }}
                onMouseEnter={(e) => {
                  if (!isSelected) e.currentTarget.style.backgroundColor = 'var(--bg-main, #f8fafc)';
                }}
                onMouseLeave={(e) => {
                  if (!isSelected) e.currentTarget.style.backgroundColor = 'transparent';
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                  <span>{lang.native}</span>
                </span>
                {isSelected && <Check size={15} color="var(--primary-blue, #0c3d6c)" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default LanguageContext;
