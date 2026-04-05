import React, { useEffect, useRef } from 'react';
import { Animated, Text, StyleSheet, Dimensions } from 'react-native';
import { fonts } from '../theme';

const SCREEN_WIDTH = Dimensions.get('window').width;

interface ErrorToastProps {
  message: string | null;
  onDismiss?: () => void;
  duration?: number; // ms before auto-dismiss, default 3500
}

export default function ErrorToast({ message, onDismiss, duration = 3500 }: ErrorToastProps) {
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!message) {
      Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: true }).start();
      return;
    }

    // Fade in
    Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }).start();

    // Auto-dismiss
    const timer = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: 300, useNativeDriver: true }).start(() => {
        onDismiss?.();
      });
    }, duration);

    return () => clearTimeout(timer);
  }, [message]);

  if (!message) return null;

  return (
    <Animated.View style={[styles.toast, { opacity }]}>
      <Text style={styles.text}>{message}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    bottom: 110, // sits above the navbar
    alignSelf: 'center',
    width: SCREEN_WIDTH - 40, // 354 equivalent
    height: 80,
    borderRadius: 100,
    backgroundColor: '#B50303',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    // subtle shadow
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 10,
    zIndex: 999,
  },
  text: {
    color: '#fff',
    fontSize: 16,
    fontFamily: fonts.bold,
    textAlign: 'center',
  },
});
