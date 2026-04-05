import React, { useState, useEffect } from 'react';
import {
  View,
  StatusBar,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Text,
  TouchableOpacity,
  Image,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import Login from './src/pages/Login';
import Home from './src/pages/Home';
import Closet from './src/pages/Closet';
import Navbar from './src/components/Navbar';
import Onboarding from './src/pages/Onboarding';
import Account from './src/pages/Account';
import {
  getStoredUser,
  getAccessToken,
  getHasSeenOnboarding,
  setHasSeenOnboarding,
  clearAuth, // Re-exporting if needed, but we already have it
} from './src/utils/authStorage';
import * as SecureStore from 'expo-secure-store';
import {
  useFonts,
  Roboto_400Regular,
  Roboto_500Medium,
  Roboto_700Bold,
} from '@expo-google-fonts/roboto';
import { colors, fonts, typography, layout } from './src/theme';

type Screen = 'upload' | 'closet' | 'account';

interface User {
  id: string;
  email: string;
  name: string;
  picture?: string;
}



export default function App() {
  const [fontsLoaded] = useFonts({
    Roboto_400Regular,
    Roboto_500Medium,
    Roboto_700Bold,
  });

  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string>('');
  const [screen, setScreen] = useState<Screen>('upload');
  const [isLoading, setIsLoading] = useState(true);
  // null = still loading from storage; false = show onboarding; true = skip
  const [hasSeenOnboarding, setHasSeenOnboardingState] = useState<boolean | null>(null);

  useEffect(() => {
    checkAuth();
  }, []);

  const checkAuth = async () => {
    try {
      const [storedUser, storedToken, seenOnboarding] = await Promise.all([
        getStoredUser(),
        getAccessToken(),
        getHasSeenOnboarding(),
      ]);
      setHasSeenOnboardingState(seenOnboarding);
      if (storedUser && storedToken) {
        setUser(storedUser);
        setAccessToken(storedToken);
        setIsAuthenticated(true);
      }
    } catch (error) {
      console.error('Auto-login failed:', error);
      // Ensure we never stay stuck on the loading screen
      setHasSeenOnboardingState(false);
    } finally {
      setIsLoading(false);
    }
  };

  const handleOnboardingComplete = async () => {
    await setHasSeenOnboarding();
    setHasSeenOnboardingState(true);
  };

  const handleLoginSuccess = (userData: User) => {
    setUser(userData);
    setIsAuthenticated(true);
    getAccessToken().then((token: string | null) => {
      if (token) setAccessToken(token);
    });
  };

  const handleLogout = () => {
    Alert.alert(
      'Sign Out',
      'Are you sure you want to sign out?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: async () => {
            await clearAuth();
            setIsAuthenticated(false);
            setUser(null);
            setAccessToken('');
            setScreen('upload');
          },
        },
      ]
    );
  };



  if (isLoading || !fontsLoaded || hasSeenOnboarding === null) {
    return (
      <SafeAreaProvider>
        <View style={[styles.container, styles.centerContent]}>
          <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Loading...</Text>
        </View>
      </SafeAreaProvider>
    );
  }

  if (!hasSeenOnboarding) {
    return (
      <SafeAreaProvider>
        <View style={styles.container}>
          <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />
          <Onboarding onComplete={handleOnboardingComplete} />
        </View>
      </SafeAreaProvider>
    );
  }

  if (!isAuthenticated) {
    return (
      <SafeAreaProvider>
        <View style={styles.container}>
          <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />
          <Login onLoginSuccess={handleLoginSuccess} />
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <View style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />
        {/* Home/camera is unmounted when not active so the camera releases properly */}
        {screen === 'upload' ? (
          <View style={styles.screen}>
            <Home onGoToCloset={() => setScreen('closet')} accessToken={accessToken} />
          </View>
        ) : null}
        <View style={[styles.screen, screen !== 'closet' && styles.hidden]}>
          <Closet user={user} accessToken={accessToken} onLogout={handleLogout} />
        </View>
        <View style={[styles.screen, screen !== 'account' && styles.hidden]}>
          <Account user={user} onLogout={handleLogout} />
        </View>
        <View style={styles.navbarLayer}>
          <Navbar activeScreen={screen} onChangeScreen={setScreen} />
        </View>
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  screen: {
    flex: 1,
  },
  hidden: {
    display: 'none',
  },
  navbarLayer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 100,
  },
  centerContent: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: colors.darkGrey,
    fontSize: 14,
    marginTop: layout.sectionGap,
    fontFamily: fonts.medium,
  },
});
