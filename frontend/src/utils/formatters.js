/**
 * Shared locale-aware formatting helpers using standard Intl APIs.
 * Supports English (en-IN), Gujarati (gu-IN), and Hindi (hi-IN).
 */

export function getIntlLocale(language) {
  if (language === 'gu') return 'gu-IN';
  if (language === 'hi') return 'hi-IN';
  return 'en-IN';
}

export function formatCurrency(amount, language = 'en', options = {}) {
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
    return `₹${safeNum.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
}

export function formatNumber(num, language = 'en', options = {}) {
  const n = Number(num);
  const safeNum = Number.isFinite(n) ? n : 0;
  const locale = getIntlLocale(language);
  try {
    return new Intl.NumberFormat(locale, options).format(safeNum);
  } catch {
    return safeNum.toLocaleString('en-IN');
  }
}

export function formatDate(dateInput, language = 'en', options = {}) {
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

export function formatDateTime(dateInput, language = 'en', options = {}) {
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

export function formatTime(dateInput, language = 'en', options = {}) {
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
