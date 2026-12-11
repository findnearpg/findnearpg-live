import { Platform } from 'react-native';

/**
 * Trusted Neighbourhoods: warm cream paper, ink text, one terracotta accent and
 * a serif display face. Checked for 4.5:1 text contrast on every surface used.
 */
export const colors = {
  bg: '#FBF6EF',
  surface: '#FFFDF9',
  surfaceAlt: '#F4EAE0',
  heading: '#231A12',
  text: '#2B2118',
  muted: '#645445',
  accent: '#B45309',
  accentPressed: '#8A3F07',
  accentSoft: '#F7E4CE',
  onAccent: '#FFFDF9',
  border: '#E4D5C2',
  borderStrong: '#CDB79C',
  success: '#2C6444',
  successSoft: '#E4EFE7',
  danger: '#A12B21',
  dangerSoft: '#F9E4E0',
  warning: '#7A5600',
  warningSoft: '#FBF0D2',
  white: '#FFFFFF',
  overlay: 'rgba(35, 26, 18, 0.5)',
} as const;

export const space = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 40,
  hero: 56,
} as const;

export const radii = {
  sm: 10,
  md: 14,
  lg: 20,
  pill: 999,
} as const;

export const type = {
  display: { fontSize: 34, lineHeight: 40, letterSpacing: -0.6 },
  title: { fontSize: 25, lineHeight: 31, letterSpacing: -0.3 },
  subtitle: { fontSize: 19, lineHeight: 26, letterSpacing: -0.1 },
  body: { fontSize: 16, lineHeight: 24 },
  small: { fontSize: 14, lineHeight: 20 },
  caption: { fontSize: 12.5, lineHeight: 16, letterSpacing: 0.2 },
} as const;

export const fonts = {
  display: Platform.select({
    ios: 'Georgia',
    android: 'serif',
    default: 'Georgia, "Times New Roman", serif',
  }),
  text: Platform.select({
    ios: 'System',
    android: 'sans-serif',
    default: '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif',
  }),
  mono: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, monospace' }),
} as const;

export const shadow = {
  card: Platform.select({
    ios: { shadowColor: '#3B2A1A', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
    android: { elevation: 2 },
    default: { boxShadow: '0 4px 14px rgba(59, 42, 26, 0.08)' },
  }),
  raised: Platform.select({
    ios: { shadowColor: '#3B2A1A', shadowOpacity: 0.16, shadowRadius: 20, shadowOffset: { width: 0, height: 8 } },
    android: { elevation: 6 },
    default: { boxShadow: '0 10px 28px rgba(59, 42, 26, 0.16)' },
  }),
} as const;

export const layout = {
  maxWidth: 720,
  gutter: 20,
  touch: 48,
} as const;
