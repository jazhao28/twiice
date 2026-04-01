import { StyleSheet, TextStyle } from 'react-native';

/** @expo-google-fonts/roboto family names */
export const fonts = {
  regular: 'Roboto_400Regular',
  medium: 'Roboto_500Medium',
  bold: 'Roboto_700Bold',
} as const;

// Style guide — colors
export const colors = {
  primary: '#1C4FC4',
  primaryDark: '#153a94',
  accent1: '#5A85E7',
  accent2: '#A8C2FF',
  lightGrey: '#E4E4E4',
  darkGrey: '#A0A0A0',
  white: '#FFFFFF',
  background: '#FFFFFF',
  backgroundMuted: '#F5F5F5',
  textPrimary: '#1a1a1a',
  textSecondary: '#A0A0A0',
  textOnPrimary: '#FFFFFF',
  error: '#B50303',
  confirmation: '#18A703',
  cardBorder: '#E4E4E4',
  overlay: 'rgba(255, 255, 255, 0.95)',
};

// Style guide — spacing (px)
export const layout = {
  marginHorizontal: 24,
  marginTop: 62,
  marginBottom: 12,
  sectionGap: 20,
  gridGap: 4,
};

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
export const typography = {
  h1: { fontFamily: fonts.bold, fontSize: 24 } satisfies TextStyle,
  h2: { fontFamily: fonts.medium, fontSize: 20 } satisfies TextStyle,
  h3: { fontFamily: fonts.medium, fontSize: 16 } satisfies TextStyle,
  h4: { fontFamily: fonts.medium, fontSize: 14 } satisfies TextStyle,
  h5: { fontFamily: fonts.bold, fontSize: 16 } satisfies TextStyle,
  body: { fontFamily: fonts.regular, fontSize: 14 } satisfies TextStyle,
  bodyBold: { fontFamily: fonts.bold, fontSize: 14 } satisfies TextStyle,
  subtitle: { fontFamily: fonts.regular, fontSize: 12 } satisfies TextStyle,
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
