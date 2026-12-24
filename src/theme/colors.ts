/**
 * Niyansh Pharma Mobile Design System (Clinical Navy + Surgical Teal)
 * Exact tokens from NIYANSH_MOBILE_BLUEPRINT.md (frontend/src/index.css)
 */

export const BRAND_COLORS = {
  primaryNavy: '#07223B',
  corporateBlue: '#0A365C',
  accentBlue: '#155E95',
  pharmaTeal: '#0F766E',
  tealBright: '#0D9488',
  amber: '#B45309',
  success: '#059669',
  danger: '#DC2626',
} as const;

export interface ThemePalette {
  mode: 'light' | 'dark';
  primary: string;
  primaryNavy: string;
  corporateBlue: string;
  primaryBlue: string;
  btnPrimary: string;
  btnPrimaryBlue: string;
  teal: string;
  tealBright: string;
  amber: string;
  amberBg: string;
  success: string;
  successBg: string;
  danger: string;
  dangerBg: string;
  background: string;
  surface: string;
  elevated: string;
  surfaceAlt: string;
  card: string;
  text: string;
  textMedium: string;
  textMuted: string;
  textInverse: string;
  border: string;
  borderSubtle: string;
  tabBarBg: string;
  tabBarBorder: string;
  tabActive: string;
  tabInactive: string;
  badgeTealBg: string;
  badgeTealText: string;
  statusBarStyle: 'light' | 'dark';
}

export const lightPalette: ThemePalette = {
  mode: 'light',
  primary: BRAND_COLORS.corporateBlue,
  primaryNavy: BRAND_COLORS.primaryNavy,
  corporateBlue: BRAND_COLORS.corporateBlue,
  primaryBlue: BRAND_COLORS.corporateBlue,
  btnPrimary: BRAND_COLORS.primaryNavy,
  btnPrimaryBlue: BRAND_COLORS.corporateBlue,
  teal: BRAND_COLORS.pharmaTeal,
  tealBright: BRAND_COLORS.tealBright,
  amber: BRAND_COLORS.amber,
  amberBg: 'rgba(180, 83, 9, 0.12)',
  success: BRAND_COLORS.success,
  successBg: 'rgba(5, 150, 105, 0.12)',
  danger: BRAND_COLORS.danger,
  dangerBg: 'rgba(220, 38, 38, 0.12)',
  background: '#F6F8FA',
  surface: '#FFFFFF',
  elevated: '#FFFFFF',
  surfaceAlt: '#EEF2F7',
  card: '#FFFFFF',
  text: '#0F172A',
  textMedium: '#334155',
  textMuted: '#64748B',
  textInverse: '#FFFFFF',
  border: '#DCE3EC',
  borderSubtle: '#EBF0F5',
  tabBarBg: '#FFFFFF',
  tabBarBorder: '#DCE3EC',
  tabActive: '#0F766E',
  tabInactive: '#64748B',
  badgeTealBg: 'rgba(15, 118, 110, 0.12)',
  badgeTealText: '#0F766E',
  statusBarStyle: 'light',
};

export const darkPalette: ThemePalette = {
  mode: 'dark',
  primary: '#38bdf8',
  primaryNavy: '#07223B',
  corporateBlue: '#0A365C',
  primaryBlue: '#38bdf8',
  btnPrimary: '#0D9488',
  btnPrimaryBlue: '#155E95',
  teal: '#2dd4bf',
  tealBright: '#0D9488',
  amber: '#F59E0B',
  amberBg: 'rgba(245, 158, 11, 0.16)',
  success: '#34d399',
  successBg: 'rgba(52, 211, 153, 0.16)',
  danger: '#EF4444',
  dangerBg: 'rgba(239, 68, 68, 0.16)',
  background: '#07111e',
  surface: '#0c1727',
  elevated: '#112036',
  surfaceAlt: '#13233b',
  card: '#0e1a2b',
  text: '#f8fafc',
  textMedium: '#cbd5e1',
  textMuted: '#94a3b8',
  textInverse: '#07111e',
  border: '#1e3148',
  borderSubtle: '#152438',
  tabBarBg: '#0c1727',
  tabBarBorder: '#1e3148',
  tabActive: '#2dd4bf',
  tabInactive: '#94a3b8',
  badgeTealBg: 'rgba(45, 212, 191, 0.16)',
  badgeTealText: '#2dd4bf',
  statusBarStyle: 'light',
};
