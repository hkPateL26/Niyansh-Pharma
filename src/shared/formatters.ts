/**
 * Shared locale-aware formatting helpers using standard Intl APIs.
 * Adapted from Niyansh Pharma web frontend (supports en-IN, gu-IN, hi-IN).
 */

export type SupportedLanguage = 'en' | 'gu' | 'hi';

export function getIntlLocale(language?: string): string {
  if (language === 'gu') return 'gu-IN';
  if (language === 'hi') return 'hi-IN';
  return 'en-IN';
}

export function formatCurrency(
  amount: number | string | null | undefined,
  language: string = 'en',
  options: Intl.NumberFormatOptions = {}
): string {
  const num = Number(amount);
  const safeNum = Number.isFinite(num) ? num : 0;
  const locale = getIntlLocale(language);
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
      ...options,
    }).format(safeNum);
  } catch {
    return `₹${safeNum.toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
}

export function formatNumber(
  num: number | string | null | undefined,
  language: string = 'en',
  options: Intl.NumberFormatOptions = {}
): string {
  const n = Number(num);
  const safeNum = Number.isFinite(n) ? n : 0;
  const locale = getIntlLocale(language);
  try {
    return new Intl.NumberFormat(locale, options).format(safeNum);
  } catch {
    return safeNum.toLocaleString('en-IN');
  }
}

export function formatDate(
  dateInput: Date | string | number | null | undefined,
  language: string = 'en',
  options: Intl.DateTimeFormatOptions = {}
): string {
  if (!dateInput) return '';
  try {
    const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
    if (Number.isNaN(d.getTime())) return String(dateInput);
    const locale = getIntlLocale(language);
    return new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      ...options,
    }).format(d);
  } catch {
    return String(dateInput);
  }
}

export function formatDateTime(
  dateInput: Date | string | number | null | undefined,
  language: string = 'en',
  options: Intl.DateTimeFormatOptions = {}
): string {
  if (!dateInput) return '';
  try {
    const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
    if (Number.isNaN(d.getTime())) return String(dateInput);
    const locale = getIntlLocale(language);
    return new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      ...options,
    }).format(d);
  } catch {
    return String(dateInput);
  }
}

export function formatTime(
  dateInput: Date | string | number | null | undefined,
  language: string = 'en',
  options: Intl.DateTimeFormatOptions = {}
): string {
  if (!dateInput) return '';
  try {
    const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
    if (Number.isNaN(d.getTime())) return String(dateInput);
    const locale = getIntlLocale(language);
    return new Intl.DateTimeFormat(locale, {
      hour: '2-digit',
      minute: '2-digit',
      ...options,
    }).format(d);
  } catch {
    return String(dateInput);
  }
}
