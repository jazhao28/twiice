import React, { useState } from 'react';
import { View, Text, StyleSheet, Alert, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { AppleSignInButton } from '../components/AppleSignInButton';
import { verifyGoogleToken, verifyAppleToken } from '../services/api';
import { saveAuth } from '../utils/authStorage';

interface LoginProps {
  onLoginSuccess: (user: { id: string; email: string; name: string; picture?: string }) => void;
}

export default function Login({ onLoginSuccess }: LoginProps) {
  const [verifying, setVerifying] = useState(false);

  const handleGoogleSignIn = async (idToken: string) => {
    setVerifying(true);
    try {
      const { user, accessToken } = await verifyGoogleToken(idToken);
      await saveAuth(accessToken, user);
      onLoginSuccess(user);
    } catch (error) {
      Alert.alert(
        'Authentication Failed',
        error instanceof Error ? error.message : 'Could not verify with server',
        [{ text: 'OK' }]
      );
    } finally {
      setVerifying(false);
    }
  };

  const handleAppleSignIn = async (identityToken: string, userInfo: any) => {
    setVerifying(true);
    try {
      const { user, accessToken } = await verifyAppleToken(identityToken, userInfo);
      await saveAuth(accessToken, user);
      onLoginSuccess(user);
    } catch (error) {
      Alert.alert(
        'Authentication Failed',
        error instanceof Error ? error.message : 'Could not verify with server',
        [{ text: 'OK' }]
      );
    } finally {
      setVerifying(false);
    }
  };

  const handleError = (error: string) => {
    if (error !== 'Sign-in was cancelled' && error !== 'Sign-in was dismissed') {
      Alert.alert('Sign-In Error', error, [{ text: 'OK' }]);
    }
  };

  if (verifying) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color="#111827" />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.brandingArea}>
        <Text style={styles.title}>twiice</Text>
        <Text style={styles.subtitle}>saving closets & the planet</Text>
      </View>

      <View style={styles.buttonArea}>
        <GoogleSignInButton
          onSuccess={handleGoogleSignIn}
          onError={handleError}
        />
        <AppleSignInButton
          onSuccess={handleAppleSignIn}
          onError={handleError}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  brandingArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 72,
    fontFamily: 'Ubuntu-Bold',
    color: '#111827',
    letterSpacing: -2,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 16,
    fontFamily: 'Ubuntu-Regular',
    color: '#6b7280',
    textAlign: 'center',
    marginTop: 10,
  },
  buttonArea: {
    paddingHorizontal: 32,
    paddingBottom: 32,
    gap: 12,
  },
});
