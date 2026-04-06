import React from 'react';
import { TouchableOpacity, Text, StyleSheet } from 'react-native';
import { colors, fonts, borderRadius, layout } from '../theme';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
}

export default function Button({ title, onPress, variant = 'primary', disabled = false }: ButtonProps) {
  return (
    <TouchableOpacity
      style={[
        styles.button,
        variant === 'primary' ? styles.primary : styles.secondary,
        disabled && styles.disabled,
      ]}
      onPress={onPress}
      activeOpacity={1}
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

const styles = StyleSheet.create({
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
    backgroundColor: colors.primary,
    borderBottomColor: colors.primaryDark,
  },
  secondary: {
    backgroundColor: colors.lightGrey,
    borderBottomColor: colors.lightGreyDark,
  },
  disabled: {
    opacity: 0.5,
  },
  text: {
    fontSize: 14,
    fontFamily: fonts.bold,
    color: colors.textOnPrimary,
  },
  textSecondary: {
    color: colors.primary,
  },
});
