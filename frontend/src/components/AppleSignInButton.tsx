import React, { useEffect } from 'react';
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  ActivityIndicator,
  View,
  Image,
} from 'react-native';
import { useAppleAuth } from '../hooks/useAppleAuth';
import { colors, fonts } from '../theme';

const BUTTON_WIDTH = 354;

interface AppleSignInButtonProps {
  onSuccess?: (identityToken: string, userInfo: any) => void;
  onError?: (error: string) => void;
  text?: string;
}

export function AppleSignInButton({
  onSuccess,
  onError,
  text = 'Log in with Apple',
}: AppleSignInButtonProps) {
  const { promptAsync, identityToken, userInfo, loading, error, state, reset, isAvailable } = useAppleAuth();

  useEffect(() => {
    if (state === 'success' && identityToken) {
      onSuccess?.(identityToken, userInfo);
    }
  }, [state, identityToken, userInfo, onSuccess]);

  useEffect(() => {
    if (state === 'error' && error) {
      onError?.(error);
    }
  }, [state, error, onError]);

  const handlePress = async () => {
    reset();
    await promptAsync();
  };

  if (!isAvailable) {
    return null;
  }

  return (
    <TouchableOpacity
      style={[styles.button, loading && styles.buttonDisabled]}
      onPress={handlePress}
      disabled={loading}
      activeOpacity={1}
    >
      {loading ? (
        <ActivityIndicator size="small" color={colors.textOnPrimary} />
      ) : (
        <View style={styles.content}>
          <Image
            source={require('../../assets/apple.png')}
            style={styles.appleIcon}
            resizeMode="contain"
          />
          <Text style={styles.text}>{text}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    width: BUTTON_WIDTH,
    minHeight: 56,
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderBottomWidth: 4,
    borderBottomColor: colors.primaryDark,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  appleIcon: {
    width: 20,
    height: 20,
    tintColor: colors.textOnPrimary,
  },
  text: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: fonts.medium,
    color: colors.textOnPrimary,
    includeFontPadding: false,
  },
});

export default AppleSignInButton;
