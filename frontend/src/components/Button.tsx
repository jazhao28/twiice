import React from 'react';
import { TouchableOpacity, Text, StyleSheet } from 'react-native';
import { colors, fonts, borderRadius, layout } from '../theme';
import { useTheme } from '../context/ThemeContext';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
}

export default function Button({ title, onPress, variant = 'primary', disabled = false }: ButtonProps) {
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  return (
    <TouchableOpacity
      style={[
        styles.button,
        variant === 'primary' ? styles.primary : styles.secondary,
        disabled && styles.disabled,
      ]}
      onPress={onPress}
      activeOpacity={0.75}
      disabled={disabled}
    >
      <Text
        style={[styles.text, variant === 'secondary' && styles.textSecondary]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.75}
      >
        {title}
      </Text>
    </TouchableOpacity>
  );
}

const getStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  button: {
    paddingVertical: 16,
    paddingHorizontal: layout.marginHorizontal,
    borderRadius: 10, // Updated to 10px
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    borderBottomWidth: 4, // Added tactile depth
  },
  primary: {
    backgroundColor: theme.primary,
    borderBottomColor: theme.primaryDark,
  },
  secondary: {
    backgroundColor: theme.backgroundMuted,
    borderBottomColor: theme.cardBorder,
  },
  disabled: {
    opacity: 0.5,
  },
  text: {
    fontSize: 14,
    fontFamily: fonts.bold,
    color: theme.textOnPrimary,
  },
  textSecondary: {
    color: theme.primary,
  },
});
