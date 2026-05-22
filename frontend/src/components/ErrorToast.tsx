import React, { useEffect, useRef } from 'react';
import { Animated, Text, StyleSheet, Dimensions } from 'react-native';
import { fonts, NAV_BAR_RESERVATION, SCREEN_BLOCK_GAP } from '../theme';
import { useTheme } from '../context/ThemeContext';

const TOAST_BOTTOM = NAV_BAR_RESERVATION + SCREEN_BLOCK_GAP;

const SCREEN_WIDTH = Dimensions.get('window').width;

interface ErrorToastProps {
  message: string | null;
  onDismiss?: () => void;
  duration?: number; // ms before auto-dismiss, default 3500
  variant?: 'error' | 'success';
}

export default function ErrorToast({ message, onDismiss, duration = 3500, variant = 'error' }: ErrorToastProps) {
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(16)).current;

  useEffect(() => {
    if (!message) {
      Animated.parallel([
        Animated.timing(opacity,     { toValue: 0,  duration: 200, useNativeDriver: true }),
        Animated.timing(translateY,  { toValue: 16, duration: 200, useNativeDriver: true }),
      ]).start();
      return;
    }

    Animated.parallel([
      Animated.timing(opacity,    { toValue: 1, duration: 220, useNativeDriver: true }),
      Animated.spring(translateY, { toValue: 0, useNativeDriver: true, tension: 200, friction: 18 }),
    ]).start();

    const timer = setTimeout(() => {
      Animated.parallel([
        Animated.timing(opacity,    { toValue: 0,  duration: 300, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: 16, duration: 300, useNativeDriver: true }),
      ]).start(() => { onDismiss?.(); });
    }, duration);

    return () => clearTimeout(timer);
  }, [message]);

  if (!message) return null;

  const bgColor = variant === 'success' ? theme.confirmation : '#B50303';

  return (
    <Animated.View style={[styles.toast, { bottom: TOAST_BOTTOM, opacity, backgroundColor: bgColor, transform: [{ translateY }] }]}>
      <Text style={styles.text}>{message}</Text>
    </Animated.View>
  );
}

const getStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  toast: {
    position: 'absolute',
    alignSelf: 'center',
    width: SCREEN_WIDTH - 40, // 354 equivalent
    height: 80,
    borderRadius: 100,
    backgroundColor: '#B50303', // overridden inline per variant
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    // subtle shadow
    shadowColor: isDark ? 'transparent' : '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 10,
    zIndex: 999,
  },
  text: {
    color: theme.textOnPrimary,
    fontSize: 16,
    fontFamily: fonts.bold,
    textAlign: 'center',
  },
});
