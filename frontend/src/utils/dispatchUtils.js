/**
 * Shared utilities for Niyansh Pharma B2B Order Tracking ID & 3-Mode Dispatch
 * Modes:
 *  1. in_person -> Person Name, Contact, Date
 *  2. courier   -> Courier Name, Tracking ID, Date
 *  3. transport -> Transport Name, Bilty No, Date
 */

import { getIntlLocale } from './formatters';

export const DISPATCH_MODES = [
  {
    key: 'in_person',
    label: 'In Person',
    shortDesc: 'Hand delivery / Counter pickup',
    accent: '#0284c7',
    bg: 'rgba(2, 132, 199, 0.08)',
    border: 'rgba(2, 132, 199, 0.35)',
  },
  {
    key: 'courier',
    label: 'Courier',
    shortDesc: 'Maruti, Delhivery, Anjani, Custom',
    accent: '#0f766e',
    bg: 'rgba(15, 118, 110, 0.08)',
    border: 'rgba(15, 118, 110, 0.35)',
  },
  {
    key: 'transport',
    label: 'Transport',
    shortDesc: 'Road transport / Lorry / Bilty',
    accent: '#ea580c',
    bg: 'rgba(234, 88, 12, 0.08)',
    border: 'rgba(234, 88, 12, 0.35)',
  },
];

export const POPULAR_COURIERS = [
  'Shree Maruti Courier',
  'Delhivery',
  'Shree Anjani Courier',
  'Trackon',
];

const CUSTOM_COURIERS_STORAGE_KEY = 'niyansh_custom_couriers';
const REMOVED_DEFAULT_COURIERS = new Set(['bluedart', 'dtdc']);

/**
 * Returns courier quick-select options with saved custom/recent couriers first,
 * merged with default couriers without case-insensitive duplicates.
 */
export function getCourierOptions() {
  let saved = [];
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage.getItem(CUSTOM_COURIERS_STORAGE_KEY) : null;
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) saved = parsed;
  } catch (_) {
    saved = [];
  }

  const seen = new Set();
  const merged = [];
  for (const item of [...saved, ...POPULAR_COURIERS]) {
    const trimmed = String(item || '').trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (REMOVED_DEFAULT_COURIERS.has(key) || seen.has(key)) continue;
    seen.add(key);
    merged.push(trimmed);
  }
  return merged;
}

/**
 * Adds a new courier or moves an existing courier to the top of the list.
 */
export function upsertCourierOption(name) {
  const trimmed = String(name || '').trim();
  const current = getCourierOptions();
  if (!trimmed) return current;

  const key = trimmed.toLowerCase();
  const updated = [trimmed, ...current.filter((item) => item.toLowerCase() !== key)];
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(CUSTOM_COURIERS_STORAGE_KEY, JSON.stringify(updated));
    }
  } catch (_) {}
  return updated;
}

/**
 * Generates a local Tracking ID candidate matching backend format (NP-TRK-XXXXXX-XXXX).
 */
export function generateTrackingId() {
  const ts = Date.now().toString().slice(-6);
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `NP-TRK-${ts}-${rand}`;
}

/**
 * Returns local calendar date in YYYY-MM-DD (avoids UTC date-shift issues).
 */
export function getTodayDateInput() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDispatchDate(dateStr, language = 'en') {
  if (!dateStr) return '';
  const locale = getIntlLocale(language);
  const match = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const dt = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    return dt.toLocaleDateString(locale, { day: '2-digit', month: 'short', year: 'numeric' });
  }
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return String(dateStr);
  return parsed.toLocaleDateString(locale, { day: '2-digit', month: 'short', year: 'numeric' });
}

export function getDispatchModeMeta(mode) {
  return DISPATCH_MODES.find((m) => m.key === mode) || null;
}

export function getDispatchModeLabel(mode) {
  const meta = getDispatchModeMeta(mode);
  return meta ? meta.label : '';
}

/**
 * Returns normalized 3-field display items for a dispatchDetails object.
 */
export function getDispatchDisplayFields(dispatchDetails) {
  if (!dispatchDetails || !dispatchDetails.mode) return [];
  const dateLabel = formatDispatchDate(dispatchDetails.dispatchDate) || dispatchDetails.dispatchDate || '—';

  if (dispatchDetails.mode === 'in_person') {
    return [
      { label: 'Person Name', value: dispatchDetails.personName || '—', type: 'text' },
      { label: 'Contact', value: dispatchDetails.contact || '—', type: 'tel' },
      { label: 'Dispatch Date', value: dateLabel, type: 'date' },
    ];
  }

  if (dispatchDetails.mode === 'courier') {
    return [
      { label: 'Courier Name', value: dispatchDetails.courierName || '—', type: 'text' },
      { label: 'Tracking ID', value: dispatchDetails.trackingId || '—', type: 'code' },
      { label: 'Dispatch Date', value: dateLabel, type: 'date' },
    ];
  }

  if (dispatchDetails.mode === 'transport') {
    return [
      { label: 'Transport Name', value: dispatchDetails.transportName || '—', type: 'text' },
      { label: 'Bilty No', value: dispatchDetails.biltyNo || '—', type: 'code' },
      { label: 'Dispatch Date', value: dateLabel, type: 'date' },
    ];
  }

  return [];
}

/**
 * Concise 1-line summary of dispatch info for tables, cards, and CSV exports.
 */
export function formatDispatchSummary(order) {
  const dd = order?.dispatchDetails;
  if (!dd || !dd.mode) return '';
  if (dd.mode === 'in_person') {
    return `In Person: ${dd.personName || 'N/A'}${dd.contact ? ` (${dd.contact})` : ''}`;
  }
  if (dd.mode === 'courier') {
    return `Courier: ${dd.courierName || 'N/A'}${dd.trackingId ? ` • ${dd.trackingId}` : ''}`;
  }
  if (dd.mode === 'transport') {
    return `Transport: ${dd.transportName || 'N/A'}${dd.biltyNo ? ` • Bilty #${dd.biltyNo}` : ''}`;
  }
  return '';
}
