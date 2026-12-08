// Palette for ActiveWatch: a car cockpit at night. Near-black (dark) or cool paper (light)
// with a faint dot grid, glass panels lit from the top edge, and one electric blue for
// actions. Green / amber / red only ever describe a trip or a warning.
//
//   background   base colour behind everything (the Backdrop draws glow + dots over it)
//   card         glass fill, glassTop/glassBottom = the vertical sheen inside a card
//   sheet        opaque surface for dialogs
//   raised       a step up inside a card (inputs, tiles, segmented track)
//   glassEdge    bright rim along the top of glass
//   primary      action colour, primaryHi = the lighter top of the action gradient
//   onPrimary    text on primary
//   text / text2 / muted   the three text roles
//   border, hairline       control edges and quiet separators
//   instrument*  the always-dark glowing hero panel (same in both themes)

export const LIGHT_COLORS = {
  background: '#E8ECF3',
  surface: 'rgba(255,255,255,0.62)',
  card: 'rgba(255,255,255,0.55)',
  glassTop: 'rgba(255,255,255,0.85)',
  glassBottom: 'rgba(255,255,255,0.35)',
  sheet: '#FFFFFF',
  raised: 'rgba(15,23,42,0.05)',
  glassEdge: 'rgba(255,255,255,0.95)',
  shadow: 'rgba(30,41,82,0.14)',
  dot: 'rgba(15,23,42,0.07)',
  glow: 'rgba(79,123,255,0.22)',

  text: '#0E1422',
  text2: '#475069',
  muted: '#6B7590',

  primary: '#3E6BF5',
  primaryHi: '#6A90FF',
  onPrimary: '#FFFFFF',
  secondary: '#475069',

  border: '#C9D0DE',
  hairline: 'rgba(15,23,42,0.08)',

  success: '#16A34A',
  warning: '#C2710C',
  danger: '#DC2626',

  instrument: '#0A0D1A',
  instrumentText: '#F2F5FF',
  instrumentText2: '#9AA5C8',
};

export const DARK_COLORS: ThemeColors = {
  background: '#06070C',
  surface: 'rgba(22,25,36,0.55)',
  card: 'rgba(255,255,255,0.045)',
  glassTop: 'rgba(255,255,255,0.10)',
  glassBottom: 'rgba(255,255,255,0.02)',
  sheet: '#161925',
  raised: 'rgba(255,255,255,0.06)',
  glassEdge: 'rgba(255,255,255,0.16)',
  shadow: 'rgba(0,0,0,0.5)',
  dot: 'rgba(255,255,255,0.06)',
  glow: 'rgba(79,123,255,0.28)',

  text: '#F2F4FA',
  text2: '#A2A9BC',
  muted: '#757D93',

  primary: '#4A74FF',
  primaryHi: '#7C9BFF',
  onPrimary: '#FFFFFF',
  secondary: '#A2A9BC',

  border: '#2C3142',
  hairline: 'rgba(255,255,255,0.08)',

  success: '#4CD991',
  warning: '#FFAE45',
  danger: '#FF5A5F',

  instrument: '#0A0D1A',
  instrumentText: '#F2F5FF',
  instrumentText2: '#9AA5C8',
};

export type ThemeColors = typeof LIGHT_COLORS;

export const getColors = (isDark: boolean) => (isDark ? DARK_COLORS : LIGHT_COLORS);

export const COLORS = LIGHT_COLORS;
