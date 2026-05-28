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
  clearAuth,
} from './src/utils/authStorage';
import { guestLogin } from './src/services/api';
import * as SecureStore from 'expo-secure-store';
import {
  useFonts,
  Roboto_400Regular,
  Roboto_500Medium,
  Roboto_700Bold,
} from '@expo-google-fonts/roboto';
import { colors, fonts, typography, layout } from './src/theme';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';

type Screen = 'upload' | 'closet' | 'account';

interface User {
  id: string;
  email: string;
  name: string;
  picture?: string;
}


const FACTS = [
  "Most clothing items are only worn 7–10 times before being discarded.",
  "Around 85% of all textiles end up in landfills each year.",
  "The average person throws away over 80 pounds of clothing yearly.",
  "Less than 1% of clothing is recycled into new garments.",
  "Extending a garment’s life by 9 months can reduce its environmental impact by up to 30%.",
];

export default function App() {
  return (
    <ThemeProvider>
      <InnerApp />
    </ThemeProvider>
  );
}

function InnerApp() {
  const { theme, isDark } = useTheme();

  const [fontsLoaded] = useFonts({
    Roboto_400Regular,
    Roboto_500Medium,
    Roboto_700Bold,
  });

  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isGuest, setIsGuest] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string>('');
  const [screen, setScreen] = useState<Screen>('upload');
  const [isLoading, setIsLoading] = useState(true);
  const [isPostLoginLoading, setIsPostLoginLoading] = useState(false);
  const [closetItemCount, setClosetItemCount] = useState<number | null>(null);
  const [closetRefreshKey, setClosetRefreshKey] = useState(0);
  // null = still loading from storage; false = show onboarding; true = skip
  const [hasSeenOnboarding, setHasSeenOnboardingState] = useState<boolean | null>(null);

  // Pick a random fact exactly once when the App mounts
  const [randomFact] = useState(() => FACTS[Math.floor(Math.random() * FACTS.length)]);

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
    setIsPostLoginLoading(true);
    setUser(userData);
    getAccessToken().then((token: string | null) => {
      if (token) setAccessToken(token);
      setIsAuthenticated(true);
      // Show the "Did you know?" screen briefly after login
      setTimeout(() => setIsPostLoginLoading(false), 3000);
    });
  };

  const handleGuestMode = async () => {
    try {
      const token = await guestLogin();
      setAccessToken(token);
    } catch {
      // Continue as guest even if the backend is unreachable
    }
    setIsGuest(true);
  };

  const handleLogout = () => {
    if (isGuest) {
      setIsGuest(false);
      setAccessToken('');
      setScreen('upload');
      return;
    }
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

  const handleDeleteAccount = async () => {
    await clearAuth();
    setIsAuthenticated(false);
    setUser(null);
    setAccessToken('');
    setScreen('upload');
  };



  if (isLoading || isPostLoginLoading || !fontsLoaded || hasSeenOnboarding === null) {
    return (
      <SafeAreaProvider>
        <View style={[styles.container, styles.centerContent, { backgroundColor: theme.background }]}>
          <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={theme.background} />
          <Image
            source={require('./assets/icons/socks.gif')}
            style={styles.loadingGif}
          />
          <View style={styles.loadingTextWrap}>
            <Text style={styles.didYouKnowTitle}>Did you know?</Text>
            <Text style={styles.didYouKnowText}>
              {randomFact}
            </Text>
          </View>
        </View>
      </SafeAreaProvider>
    );
  }

  if (!isAuthenticated && !isGuest) {
    return (
      <SafeAreaProvider>
        <View style={[styles.container, { backgroundColor: theme.background }]}>
          <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={theme.background} />
          <Login onLoginSuccess={handleLoginSuccess} onGuestMode={handleGuestMode} />
        </View>
      </SafeAreaProvider>
    );
  }

  if (!hasSeenOnboarding && !isGuest) {
    return (
      <SafeAreaProvider>
        <View style={[styles.container, { backgroundColor: theme.background }]}>
          <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={theme.background} />
          <Onboarding onComplete={handleOnboardingComplete} />
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={theme.background} />
        {/* Home/camera is unmounted when not active so the camera releases properly */}
        {screen === 'upload' ? (
          <View style={styles.screen}>
            <Home onGoToCloset={() => setScreen('closet')} accessToken={accessToken} onAddedToCloset={() => setClosetRefreshKey(k => k + 1)} />
          </View>
        ) : null}
        <View style={[StyleSheet.absoluteFillObject, screen !== 'closet' && { display: 'none' }]}>
          <Closet user={user} accessToken={accessToken} onLogout={handleLogout} onItemCountChange={setClosetItemCount} refreshKey={closetRefreshKey} />
        </View>
        <View style={[StyleSheet.absoluteFillObject, screen !== 'account' && { display: 'none' }]}>
          <Account user={user} onLogout={handleLogout} onDeleteAccount={handleDeleteAccount} accessToken={accessToken} itemCount={closetItemCount} />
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
  loadingGif: {
    width: 175,
    height: 200,
    resizeMode: 'contain' as const,
    marginBottom: 32,
  },
  loadingTextWrap: {
    width: 276,
    alignItems: 'center',
  },
  didYouKnowTitle: {
    fontFamily: fonts.bold,
    fontSize: 24,
    lineHeight: 28,
    color: colors.primary,
    textAlign: 'center',
    marginBottom: 8,
  },
  didYouKnowText: {
    fontFamily: fonts.medium,
    fontSize: 16,
    lineHeight: 21,
    color: colors.primary,
    textAlign: 'center',
  },
});
