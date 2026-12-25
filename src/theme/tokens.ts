/**
 * SpyVoice Design System Tokens
 * Playful blue & white party-game aesthetic inspired by modern voice-room games.
 * Accessible contrast, crisp surfaces, gold strictly for coins/ranks/honor.
 */

export const Colors = {
  // Home & neutral surfaces
  homeBackground: '#EEF5FF',
  homeBackgroundAlt: '#F7FAFF',
  surface: '#FFFFFF',
  surfaceMuted: '#F1F5FB',
  surfaceTint: '#E6F0FF',
  border: '#D7E4F5',
  borderSubtle: '#E6EEF9',

  // Voice Room vibrant sky-to-royal blue gradient
  roomGradientTop: '#1EA0FF',
  roomGradientMid: '#1976F5',
  roomGradientBottom: '#0E49B5',
  roomGlass: 'rgba(255, 255, 255, 0.16)',
  roomGlassStrong: 'rgba(255, 255, 255, 0.26)',
  roomGlassBorder: 'rgba(255, 255, 255, 0.34)',
  roomSurfaceOverlay: 'rgba(7, 36, 94, 0.38)',

  // Brand primary
  primary: '#1976F5',
  primaryDark: '#0F56BD',
  primaryLight: '#4CA3FF',
  primarySoft: '#E3F0FF',

  // Semantic states
  success: '#17B978',
  successDark: '#0F8E5A',
  successSoft: '#E2F8EE',

  danger: '#E84545',
  dangerDark: '#B82A2A',
  dangerSoft: '#FDE9E9',

  // Gold / Amber strictly for Coins, Ranks, Honor banners
  gold: '#F5B014',
  goldDark: '#B97800',
  goldLight: '#FFE08A',
  goldSoft: '#FFF6DB',

  // Typography
  textPrimary: '#10213D',
  textSecondary: '#4B607F',
  textMuted: '#7B8FA8',
  textInverse: '#FFFFFF',
  textInverseMuted: 'rgba(255, 255, 255, 0.82)',

  // Overlays
  backdrop: 'rgba(8, 22, 49, 0.62)',
} as const;

export const Spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const Radii = {
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 26,
  pill: 999,
} as const;

export const Typography = {
  heroTitle: { fontSize: 24, lineHeight: 30, fontWeight: '800' as const, letterSpacing: -0.3 },
  screenTitle: { fontSize: 20, lineHeight: 26, fontWeight: '800' as const, letterSpacing: -0.2 },
  sectionTitle: { fontSize: 16, lineHeight: 22, fontWeight: '700' as const },
  cardTitle: { fontSize: 15, lineHeight: 20, fontWeight: '700' as const },
  body: { fontSize: 14, lineHeight: 20, fontWeight: '500' as const },
  bodyBold: { fontSize: 14, lineHeight: 20, fontWeight: '700' as const },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '600' as const },
  micro: { fontSize: 11, lineHeight: 14, fontWeight: '700' as const },
  timer: { fontSize: 16, lineHeight: 20, fontWeight: '800' as const, fontVariant: ['tabular-nums'] as ('tabular-nums')[] },
  coinValue: { fontSize: 14, lineHeight: 18, fontWeight: '800' as const, fontVariant: ['tabular-nums'] as ('tabular-nums')[] },
  secretWord: { fontSize: 28, lineHeight: 34, fontWeight: '900' as const, letterSpacing: 0.4 },
} as const;

export const TouchTarget = {
  min: 44,
  control: 52,
  cta: 54,
} as const;

export const Shadows = {
  card: {
    shadowColor: '#0E336B',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 4,
  },
  hero: {
    shadowColor: '#0F56BD',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.24,
    shadowRadius: 18,
    elevation: 8,
  },
  floating: {
    shadowColor: '#061B44',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 12,
    elevation: 6,
  },
  button: {
    shadowColor: '#0E336B',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.16,
    shadowRadius: 8,
    elevation: 3,
  },
} as const;

export const AvatarPalettes = [
  { id: 'sky', bg: '#48A9FF', fg: '#FFFFFF', label: 'Sky Blue' },
  { id: 'mint', bg: '#18C784', fg: '#FFFFFF', label: 'Mint Splash' },
  { id: 'coral', bg: '#FF6B6B', fg: '#FFFFFF', label: 'Coral Pop' },
  { id: 'amber', bg: '#F5B014', fg: '#3A2300', label: 'Sunny Gold' },
  { id: 'indigo', bg: '#5B6CFF', fg: '#FFFFFF', label: 'Royal Indigo' },
  { id: 'teal', bg: '#0FB5BA', fg: '#FFFFFF', label: 'Ocean Teal' },
] as const;
