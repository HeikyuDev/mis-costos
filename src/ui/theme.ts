export interface Palette {
  background: string;
  surface: string;
  surfaceMuted: string;
  text: string;
  textMuted: string;
  border: string;
  fieldBorder: string;
  primary: string;
  onPrimary: string;
  primarySoft: string;
  onPrimarySoft: string;
  chart: string;
  chartTrack: string;
  danger: string;
  scrim: string;
}

export type Scheme = 'light' | 'dark';

/** Quiet grays carry the interface; the muted wine marks what matters. */
export const palettes: Record<Scheme, Palette> = {
  light: {
    background: '#F4F5F5',
    surface: '#FFFFFF',
    surfaceMuted: '#EBECED',
    text: '#25282A',
    textMuted: '#5B6064',
    border: '#DFE1E2',
    fieldBorder: '#85898D',
    primary: '#6B3F48',
    onPrimary: '#FFFFFF',
    primarySoft: '#EDE7E8',
    onPrimarySoft: '#5A353D',
    chart: '#8A5F68',
    chartTrack: '#EBECED',
    danger: '#8C3F37',
    scrim: 'rgba(30, 32, 34, 0.45)',
  },
  dark: {
    background: '#1D1F20',
    surface: '#27292B',
    surfaceMuted: '#323537',
    text: '#E4E6E7',
    textMuted: '#A9ADB0',
    border: '#393C3E',
    fieldBorder: '#7F8488',
    primary: '#C2A7AB',
    onPrimary: '#2C1C1F',
    primarySoft: '#3B3536',
    onPrimarySoft: '#D8C5C8',
    chart: '#A98E93',
    chartTrack: '#323537',
    danger: '#D9A098',
    scrim: 'rgba(0, 0, 0, 0.55)',
  },
};

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32 } as const;
export const radius = { s: 8, m: 12, l: 16, full: 999 } as const;
export const MIN_TARGET = 48;

export const fonts = { regular: 'Figtree_400Regular', semibold: 'Figtree_600SemiBold' } as const;

export const type = {
  display: { fontFamily: fonts.semibold, fontSize: 32, lineHeight: 40 },
  title: { fontFamily: fonts.semibold, fontSize: 20, lineHeight: 28 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
  strong: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 24 },
  small: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20 },
  label: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 20 },
} as const;
