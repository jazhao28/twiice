import { StyleSheet, TextStyle } from 'react-native';

/** @expo-google-fonts/roboto family names */
export const fonts = {
  regular: 'Roboto_400Regular',
  medium: 'Roboto_500Medium',
  bold: 'Roboto_700Bold',
} as const;

// Style guide — colors
export const lightTheme = {
  primary: '#1C4FC4',
  primaryDark: '#153a94',
  accent1: '#5A85E7',
  accent2: '#A8C2FF',
  lightGrey: '#E4E4E4',
  lightGreyDark: '#CCCCCC',
  darkGrey: '#A0A0A0',
  white: '#FFFFFF',
  background: '#FFFFFF',
  backgroundMuted: '#F5F5F5',
  textPrimary: '#1a1a1a',
  textSecondary: '#A0A0A0',
  textOnPrimary: '#FFFFFF',
  error: '#B50303',
  warning: '#D97706',
  confirmation: '#18A703',
  cardBorder: '#E4E4E4',
  overlay: 'rgba(255, 255, 255, 0.95)',
};

export const darkTheme = {
  primary: '#A8C2FF', // Accent-Blue-2
  primaryDark: '#5A85E7',
  accent1: '#1C4FC4',
  accent2: '#1C4FC4',
  lightGrey: '#333333',
  lightGreyDark: '#262626',
  darkGrey: '#888888',
  white: '#FFFFFF',
  background: '#151515', // Dark Grey/Black background
  backgroundMuted: '#1E1E1E',
  textPrimary: '#FFFFFF',
  textSecondary: '#CCCCCC',
  textOnPrimary: '#151515', // Ensuring button text reads dark against light blue
  error: '#FF4C4C',
  warning: '#F59E0B',
  confirmation: '#28E012',
  cardBorder: '#333333',
  overlay: 'rgba(21, 21, 21, 0.95)',
};

// Fallback legacy export to prevent crashes during component conversions
export const colors = lightTheme;

// Style guide — spacing (px)
export const layout = {
  marginHorizontal: 24,
  marginTop: 62,
  marginBottom: 12,
  sectionGap: 20,
  gridGap: 4,
};

/** Floating tab pill height — keep in sync with `Navbar` `bar` style */
export const NAV_BAR_PILL_HEIGHT = 64;
/**
 * Bottom inset scroll areas should reserve so content clears the tab bar.
 * Pill + typical home-indicator band + small gap (navbar uses safe-area for the real inset).
 */
export const NAV_BAR_RESERVATION = NAV_BAR_PILL_HEIGHT + 42;

/** Alias for `layout.sectionGap` — gaps between major vertical blocks */
export const SCREEN_BLOCK_GAP = layout.sectionGap;

/**
 * Trailing spacer after controls when the last section already has marginBottom: sectionGap.
 * sectionGap + NAV_BAR_COLUMN_TAIL === NAV_BAR_RESERVATION
 */
export const NAV_BAR_COLUMN_TAIL = NAV_BAR_RESERVATION - layout.sectionGap;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const borderRadius = {
  sm: 8,
  md: 12,
  lg: 14,
  xl: 20,
  pill: 999,
};

export const shadows = {
  sm: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 2,
  },
  md: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 4,
  },
};

/** Typography scale from style guide */
export const typography: Record<string, TextStyle> = {
  h1: { fontFamily: fonts.bold, fontSize: 24 },
  h2: { fontFamily: fonts.medium, fontSize: 20 },
  h3: { fontFamily: fonts.medium, fontSize: 16 },
  h4: { fontFamily: fonts.medium, fontSize: 14 },
  h5: { fontFamily: fonts.bold, fontSize: 16 },
  body: { fontFamily: fonts.regular, fontSize: 14 },
  bodyBold: { fontFamily: fonts.bold, fontSize: 14 },
  subtitle: { fontFamily: fonts.regular, fontSize: 12 },
};

export const commonStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  screenPadding: {
    paddingHorizontal: layout.marginHorizontal,
  },
});
