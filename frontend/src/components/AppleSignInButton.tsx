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
    backgroundColor: '#000',
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 52,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  appleIcon: {
    width: 24,
    height: 24,
    marginRight: 12,
  },
  text: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
  },
});

export default AppleSignInButton;
