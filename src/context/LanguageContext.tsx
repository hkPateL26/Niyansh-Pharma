import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SupportedLanguage } from '../shared/formatters';

import enCommon from '../shared/locales/en/common.json';
import enHome from '../shared/locales/en/home.json';
import enProducts from '../shared/locales/en/products.json';
import enB2b from '../shared/locales/en/b2b.json';
import enMobile from '../shared/locales/en/mobile.json';

import guCommon from '../shared/locales/gu/common.json';
import guHome from '../shared/locales/gu/home.json';
import guProducts from '../shared/locales/gu/products.json';
import guB2b from '../shared/locales/gu/b2b.json';
import guMobile from '../shared/locales/gu/mobile.json';

import hiCommon from '../shared/locales/hi/common.json';
import hiHome from '../shared/locales/hi/home.json';
import hiProducts from '../shared/locales/hi/products.json';
import hiB2b from '../shared/locales/hi/b2b.json';
import hiMobile from '../shared/locales/hi/mobile.json';

const LANG_STORAGE_KEY = 'niyansh_lang';

export const SUPPORTED_LANGUAGES: Array<{
  code: SupportedLanguage;
  label: string;
  nativeLabel: string;
}> = [
  { code: 'en', label: 'EN', nativeLabel: 'English' },
  { code: 'gu', label: 'GU', nativeLabel: 'ગુજરાતી' },
  { code: 'hi', label: 'HI', nativeLabel: 'हिन्दी' },
];

type Dict = Record<string, unknown>;

const LOCALE_BUNDLES: Record<SupportedLanguage, Dict> = {
  en: { ...enCommon, ...enHome, ...enProducts, ...enB2b, ...enMobile },
  gu: { ...guCommon, ...guHome, ...guProducts, ...guB2b, ...guMobile },
  hi: { ...hiCommon, ...hiHome, ...hiProducts, ...hiB2b, ...hiMobile },
};

function getNestedValue(obj: Dict, path: string): string | undefined {
  const parts = path.split('.');
  let current: unknown = obj;
  for (const part of parts) {
    if (current && typeof current === 'object' && part in (current as Dict)) {
      current = (current as Dict)[part];
    } else {
      return undefined;
    }
  }
  return typeof current === 'string' ? current : undefined;
}

interface LanguageContextValue {
  language: SupportedLanguage;
  setLanguage: (lang: SupportedLanguage) => void;
  t: (key: string, fallback?: string) => string;
}

const LanguageContext = createContext<LanguageContextValue>({
  language: 'en',
  setLanguage: () => {},
  t: (key, fallback) => fallback || key,
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<SupportedLanguage>('en');

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(LANG_STORAGE_KEY)
      .then((saved) => {
        if (!mounted) return;
        if (saved === 'en' || saved === 'gu' || saved === 'hi') {
          setLanguageState(saved);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const setLanguage = useCallback((lang: SupportedLanguage) => {
    setLanguageState(lang);
    AsyncStorage.setItem(LANG_STORAGE_KEY, lang).catch(() => {});
  }, []);

  const t = useCallback(
    (key: string, fallback?: string) => {
      const value = getNestedValue(LOCALE_BUNDLES[language], key);
      if (value !== undefined) return value;
      const enValue = getNestedValue(LOCALE_BUNDLES.en, key);
      if (enValue !== undefined) return enValue;
      return fallback ?? key;
    },
    [language]
  );

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
