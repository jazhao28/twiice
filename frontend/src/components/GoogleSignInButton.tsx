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

interface GoogleSignInButtonProps {
  /** Called when ID token is successfully obtained */
  onSuccess?: (idToken: string) => void;
  /** Called when sign-in fails */
  onError?: (error: string) => void;
  /** Custom button text */
  text?: string;
}

/**
 * Google Sign-In button component
 * 
 * @example
 * ```tsx
 * <GoogleSignInButton 
 *   onSuccess={async (idToken) => {
 *     // Verify token on your backend
 *     const user = await api.verifyGoogleToken(idToken);
 *     navigation.navigate('Home');
 *   }}
 *   onError={(error) => {
 *     Alert.alert('Sign-in failed', error);
 *   }}
 * />
 * ```
 */
export function GoogleSignInButton({
  onSuccess,
  onError,
  text = 'Continue with Google',
}: GoogleSignInButtonProps) {
  const { promptAsync, idToken, loading, error, state, reset } = useGoogleAuth();

  // Handle successful authentication
  useEffect(() => {
    if (state === 'success' && idToken) {
      onSuccess?.(idToken);
    }
  }, [state, idToken, onSuccess]);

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

  return (
    <TouchableOpacity
      style={[styles.button, loading && styles.buttonDisabled]}
      onPress={handlePress}
      disabled={loading}
      activeOpacity={0.8}
    >
      {loading ? (
        <ActivityIndicator size="small" color="#000" />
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

const styles = StyleSheet.create({
  button: {
    backgroundColor: '#fff',
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  googleIcon: {
    width: 20,
    height: 20,
    marginRight: 12,
  },
  text: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
});

export default GoogleSignInButton;

