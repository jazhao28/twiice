import { StyleSheet } from 'react-native';

// Color palette
export const colors = {
  background: '#112e19',
  card: '#1a4024',
  primary: '#58cc02',
  primaryDark: '#3b8202',
  white: '#fff',
  gray: '#9ca3af',
  grayDark: '#6b7280',
  error: '#dc2626',
};

// Spacing
export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
};

// Common styles
export const commonStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: spacing.md,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  imageContainer: {
    borderRadius: 12,
    overflow: 'hidden',
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: colors.white,
  },
  subtitle: {
    fontSize: 16,
    color: colors.gray,
  },
});

