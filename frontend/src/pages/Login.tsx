import React, { useState } from 'react';
import { View, Text, StyleSheet, Alert, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { verifyGoogleToken } from '../services/api';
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
      
      // Save auth data securely for persistent login
      await saveAuth(accessToken, user);
      
      console.log('✅ Authentication successful');
      console.log('User:', user.email);
      console.log('Access Token saved securely');
      
      // Call the success callback
      onLoginSuccess(user);
    } catch (error) {
      console.error('❌ Backend verification failed:', error);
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
    console.error('❌ Google Sign-In error:', error);
    if (error !== 'Sign-in was cancelled' && error !== 'Sign-in was dismissed') {
      Alert.alert('Sign-In Error', error, [{ text: 'OK' }]);
    }
  };

  if (verifying) {
    return (
      <View style={styles.container}>
        <SafeAreaView edges={['top', 'bottom']} style={styles.safeArea}>
          <View style={styles.verifyingContainer}>
            <ActivityIndicator size="large" color="#58cc02" />
            <Text style={styles.verifyingText}>Verifying with server...</Text>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <SafeAreaView edges={['top', 'bottom']} style={styles.safeArea}>
        <View style={styles.content}>
          <View style={styles.header}>
            <Text style={styles.title}>ClosetLens</Text>
            <Text style={styles.subtitle}>
              Sign in to continue
            </Text>
          </View>

          <View style={styles.buttonContainer}>
            <GoogleSignInButton
              onSuccess={handleGoogleSignIn}
              onError={handleError}
            />
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#112e19',
  },
  safeArea: {
    flex: 1,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  header: {
    alignItems: 'center',
    marginBottom: 64,
  },
  title: {
    fontSize: 48,
    fontWeight: '700',
    color: '#fff',
    marginBottom: 12,
    letterSpacing: -1,
  },
  subtitle: {
    fontSize: 18,
    color: '#9ca3af',
    textAlign: 'center',
  },
  buttonContainer: {
    width: '100%',
  },
  verifyingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  verifyingText: {
    fontSize: 16,
    color: '#9ca3af',
    marginTop: 16,
  },
});

