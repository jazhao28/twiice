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
  googleIcon: {
    width: 20,
    height: 20,
    marginRight: 10,
  },
  text: {
    fontSize: 15,
    fontFamily: 'Ubuntu-Medium',
    color: '#111827',
  },
});

export default GoogleSignInButton;

