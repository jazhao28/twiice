import React, { useState } from 'react';
import { View, Text, StyleSheet, Alert, ActivityIndicator, Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { AppleSignInButton } from '../components/AppleSignInButton';
import { verifyGoogleToken, verifyAppleToken } from '../services/api';
import { saveAuth } from '../utils/authStorage';

interface LoginProps {
  onLoginSuccess: (user: { id: string; email: string; name: string; picture?: string }) => void;
}

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');
const ARC_DIAMETER = screenWidth * 2.5;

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
        <View style={styles.verifyingContainer}>
          <ActivityIndicator size="large" color="#10b981" />
          <Text style={styles.verifyingText}>Verifying</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <SafeAreaView edges={['top']} style={styles.safeArea}>
        <View style={styles.brandingArea}>
          <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit>ClosetLens</Text>
          <Text style={styles.subtitle}>Your smart wardrobe assistant.</Text>
        </View>

        <View style={styles.bottomArea}>
          {/* Curved background using circular shape */}
          <View style={styles.curveContainer}>
            <View pointerEvents="none" style={styles.bottomCircle} />
          </View>
          
          <View style={styles.buttonWrapper}>
            <View style={styles.buttonContainer}>
              <GoogleSignInButton
                onSuccess={handleGoogleSignIn}
                onError={handleError}
              />
              <AppleSignInButton
                onSuccess={handleAppleSignIn}
                onError={handleError}
              />
            </View>
            <SafeAreaView edges={['bottom']} />
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  safeArea: {
    flex: 1,
  },
  brandingArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  title: {
    fontSize: 64,
    fontFamily: 'Ubuntu-Bold',
    color: '#111827',
    marginBottom: 16,
    letterSpacing: -2,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 22,
    fontFamily: 'Ubuntu-Medium',
    color: '#6b7280',
    textAlign: 'center',
    lineHeight: 32,
  },
  bottomArea: {
    width: '100%',
    backgroundColor: 'transparent',
    justifyContent: 'center',
    alignItems: 'center',
    minHeight: 360,
  },
  curveContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 600,
  },
  bottomCircle: {
    position: 'absolute',
    bottom: -(ARC_DIAMETER * 0.65),
    width: ARC_DIAMETER,
    height: ARC_DIAMETER,
    borderRadius: ARC_DIAMETER / 2,
    left: (screenWidth - ARC_DIAMETER) / 2,
    backgroundColor: '#10b981',
  },
  buttonWrapper: {
    width: '100%',
    alignItems: 'center',
    paddingHorizontal: 32,
    zIndex: 10,
  },
  buttonContainer: {
    width: '100%',
    maxWidth: 400,
    gap: 14,
  },
  verifyingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  verifyingText: {
    fontSize: 17,
    fontFamily: 'Ubuntu-Medium',
    color: '#9ca3af',
    marginTop: 20,
  },
});
