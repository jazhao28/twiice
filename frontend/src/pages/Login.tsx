import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Image,
  TouchableOpacity,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { AppleSignInButton } from '../components/AppleSignInButton';
import { verifyGoogleToken, verifyAppleToken } from '../services/api';
import { saveAuth } from '../utils/authStorage';
import { colors, fonts } from '../theme';
import { useTheme } from '../context/ThemeContext';

// Only fade in on cold start — remounting after logout should not replay the animation.
let hasPlayedLoginEntrance = false;

interface LoginProps {
  onLoginSuccess: (user: { id: string; email: string; name: string; picture?: string }) => void;
  onGuestMode: () => void;
}

export default function Login({ onLoginSuccess, onGuestMode }: LoginProps) {
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const [verifying, setVerifying] = useState(false);
  const fadeAnim = useRef(new Animated.Value(hasPlayedLoginEntrance ? 1 : 0)).current;

  useEffect(() => {
    if (hasPlayedLoginEntrance) {
      fadeAnim.setValue(1);
      return;
    }
    hasPlayedLoginEntrance = true;
    Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }).start();
  }, [fadeAnim]);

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
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <Animated.View style={{ flex: 1, opacity: fadeAnim }}>
      <View style={styles.brandingArea}>
        <Image
          source={require('../../assets/icons/hanger-logo.png')}
          style={styles.logo}
          resizeMode="contain"
        />
        <Text style={styles.title}>twiice</Text>
        <Text style={styles.subtitle}>saving closets & the planet</Text>
      </View>

      <View style={styles.buttonArea}>
        <GoogleSignInButton
          onSuccess={handleGoogleSignIn}
          onError={handleError}
          text="Log in with Google"
        />
        <AppleSignInButton
          onSuccess={handleAppleSignIn}
          onError={handleError}
          text="Log in with Apple"
        />
        <TouchableOpacity onPress={onGuestMode} activeOpacity={0.7} style={styles.guestBtn}>
          <Text style={styles.guestBtnText}>Continue without an account</Text>
        </TouchableOpacity>
      </View>
      </Animated.View>
    </SafeAreaView>
  );
}

const getStyles = (theme: any, _isDark: boolean) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.background,
  },
  brandingArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    width: 140,
    height: 88,
    marginBottom: 8,
  },
  title: {
    fontFamily: fonts.regular,
    fontSize: 96,
    lineHeight: 96,
    letterSpacing: 0.25,
    color: theme.primary,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: fonts.medium,
    fontSize: 20,
    lineHeight: 21,
    letterSpacing: 0,
    color: theme.primary,
    textAlign: 'center',
    marginTop: 4,
  },
  buttonArea: {
    alignItems: 'center',
    paddingBottom: 36,
    gap: 12,
  },
  guestBtn: {
    marginTop: 4,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  guestBtnText: {
    fontFamily: fonts.medium,
    fontSize: 14,
    color: theme.darkGrey ?? '#888',
    textDecorationLine: 'underline',
  },
});
