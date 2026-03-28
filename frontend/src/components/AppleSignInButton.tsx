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

interface AppleSignInButtonProps {
  /** Called when identity token is successfully obtained */
  onSuccess?: (identityToken: string, userInfo: any) => void;
  /** Called when sign-in fails */
  onError?: (error: string) => void;
  /** Custom button text */
  text?: string;
}

export function AppleSignInButton({
  onSuccess,
  onError,
  text = 'Continue with Apple',
}: AppleSignInButtonProps) {
  const { promptAsync, identityToken, userInfo, loading, error, state, reset, isAvailable } = useAppleAuth();

  // Handle successful authentication
  useEffect(() => {
    if (state === 'success' && identityToken) {
      onSuccess?.(identityToken, userInfo);
    }
  }, [state, identityToken, userInfo, onSuccess]);

  // Handle errors
  useEffect(() => {
    if (state === 'error' && error) {
      onError?.(error);
    }
  }, [state, error, onError]);

  const handlePress = async () => {
    reset(); // Clear any previous state
    await promptAsync();
  };

  // Don't render if Apple Sign In is not available
  if (!isAvailable) {
    return null;
  }

  return (
    <TouchableOpacity
      style={[styles.button, loading && styles.buttonDisabled]}
      onPress={handlePress}
      disabled={loading}
      activeOpacity={0.8}
    >
      {loading ? (
        <ActivityIndicator size="small" color="#fff" />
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
    backgroundColor: '#ebebeb',
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 56,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  appleIcon: {
    width: 20,
    height: 20,
    marginRight: 10,
    tintColor: '#111827',
  },
  text: {
    fontSize: 15,
    fontFamily: 'Ubuntu-Medium',
    color: '#111827',
  },
});

export default AppleSignInButton;
