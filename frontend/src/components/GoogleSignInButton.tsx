import React, { useEffect } from 'react';
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  ActivityIndicator,
  View,
  Image,
} from 'react-native';
import { useGoogleAuth } from '../hooks/useGoogleAuth';
import { colors, fonts } from '../theme';
import { useTheme } from '../context/ThemeContext';

const BUTTON_WIDTH = 354;

interface GoogleSignInButtonProps {
  onSuccess?: (idToken: string) => void;
  onError?: (error: string) => void;
  text?: string;
}

export function GoogleSignInButton({
  onSuccess,
  onError,
  text = 'Log in with Google',
}: GoogleSignInButtonProps) {
  const { promptAsync, idToken, loading, error, state, reset } = useGoogleAuth();
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);

  useEffect(() => {
    if (state === 'success' && idToken) {
      onSuccess?.(idToken);
    }
  }, [state, idToken, onSuccess]);

  useEffect(() => {
    if (state === 'error' && error) {
      onError?.(error);
    }
  }, [state, error, onError]);

  const handlePress = async () => {
    reset();
    await promptAsync();
  };

  return (
    <TouchableOpacity
      style={[styles.button, loading && styles.buttonDisabled]}
      onPress={handlePress}
      disabled={loading}
      activeOpacity={0.75}
    >
      {loading ? (
        <ActivityIndicator size="small" color={theme.textOnPrimary} />
      ) : (
        <View style={styles.content}>
          <Image
            source={require('../../assets/google.png')}
            style={styles.googleIcon}
            resizeMode="contain"
          />
          <Text style={styles.text}>{text}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const getStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  button: {
    width: BUTTON_WIDTH,
    minHeight: 56,
    backgroundColor: theme.primary,
    borderRadius: 10,
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderBottomWidth: 4,
    borderBottomColor: theme.primaryDark,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  googleIcon: {
    width: 20,
    height: 20,
  },
  text: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: fonts.medium,
    color: theme.textOnPrimary,
    includeFontPadding: false,
  },
});

export default GoogleSignInButton;
