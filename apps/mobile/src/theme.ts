export const colors = {
  bg: '#FCFCFB',
  surface: '#FFFFFF',
  surfaceAlt: '#F5F5F2',
  heading: '#202321',
  text: '#292D2A',
  muted: '#626661',
  accent: '#BC4321',
  accentPressed: '#983315',
  accentSoft: '#FFF0E7',
  onAccent: '#FFFFFF',
  secondary: '#155B4D',
  sand: '#FFF6EB',
  border: '#E4E3DF',
  borderStrong: '#CACCC6',
  success: '#196449',
  successSoft: '#E7F6EE',
  danger: '#A62C26',
  dangerSoft: '#FFF0EF',
  warning: '#805000',
  warningSoft: '#FFF3D5',
  info: '#284F72',
  infoSoft: '#EDF5FB',
  white: '#FFFFFF',
  overlay: 'rgba(30,32,29,0.45)',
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
export const radii = { sm: 8, md: 12, lg: 16, pill: 999 } as const;
export const type = {
  display: { fontSize: 32, lineHeight: 40, letterSpacing: -1 },
  title: { fontSize: 24, lineHeight: 31, letterSpacing: -0.65 },
  subtitle: { fontSize: 18, lineHeight: 25, letterSpacing: -0.35 },
  body: { fontSize: 16, lineHeight: 24 },
  small: { fontSize: 14, lineHeight: 21 },
  caption: { fontSize: 13, lineHeight: 18, letterSpacing: 0 },
} as const;

export const fonts = {
  text: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  strong: 'Inter_600SemiBold',
  display: 'Inter_700Bold',
} as const;
export const shadow = {
  card: { boxShadow: '0 2px 4px rgba(38,31,18,0.035)' },
  raised: { boxShadow: '0 5px 16px rgba(79,52,27,0.08)' },
} as const;
export const layout = { maxWidth: 1240, gutter: 20, touch: 48, form: 560, reading: 780 } as const;
