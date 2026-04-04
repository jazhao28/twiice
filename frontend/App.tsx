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

function AccountScreen({ user, onLogout, onResetOnboarding }: { user: User | null; onLogout: () => void; onResetOnboarding: () => void }) {
  return (
    <SafeAreaView style={accountStyles.container} edges={['top']}>
      <Text style={accountStyles.title}>Account</Text>
      <View style={accountStyles.card}>
        {user?.picture ? (
          <Image source={{ uri: user.picture }} style={accountStyles.avatar} />
        ) : (
          <View style={accountStyles.avatarPlaceholder}>
            <Text style={accountStyles.avatarInitial}>
              {user?.name?.[0]?.toUpperCase() ?? '?'}
            </Text>
          </View>
        )}
        <Text style={accountStyles.name}>{user?.name ?? '—'}</Text>
        <Text style={accountStyles.email}>{user?.email ?? '—'}</Text>
      </View>
      <TouchableOpacity style={accountStyles.logoutBtn} onPress={onLogout} activeOpacity={0.8}>
        <Text style={accountStyles.logoutText}>Sign Out</Text>
      </TouchableOpacity>

      <TouchableOpacity style={accountStyles.resetBtn} onPress={onResetOnboarding} activeOpacity={0.8}>
        <Text style={accountStyles.resetText}>Debug: Reset App & Onboarding</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const accountStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: layout.marginHorizontal,
  },
  title: {
    ...typography.h1,
    color: colors.textPrimary,
    marginTop: layout.marginBottom,
    marginBottom: layout.sectionGap,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.03)',
    marginBottom: layout.sectionGap,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.05,
    shadowRadius: 16,
    elevation: 3,
  },
  avatar: { width: 80, height: 80, borderRadius: 40, marginBottom: 16 },
  avatarPlaceholder: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  avatarInitial: { fontSize: 32, fontFamily: fonts.bold, color: colors.textOnPrimary },
  name: { ...typography.h2, color: colors.textPrimary, marginBottom: 6 },
  email: { ...typography.body, color: colors.darkGrey },
  logoutBtn: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingVertical: 18,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,59,48,0.1)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 12,
    elevation: 2,
  },
  logoutText: { fontSize: 14, fontFamily: fonts.bold, color: colors.error },
  resetBtn: {
    backgroundColor: 'transparent',
    borderRadius: 16,
    paddingVertical: 18,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.05)',
    marginTop: 12,
  },
  resetText: { fontSize: 14, fontFamily: fonts.medium, color: colors.darkGrey },
});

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

  const handleResetOnboarding = async () => {
    Alert.alert(
      'Reset App',
      'This will clear your login and show the onboarding screens again. Are you sure?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: async () => {
             await clearAuth();
             await SecureStore.deleteItemAsync('hasSeenOnboarding');
             setIsAuthenticated(false);
             setUser(null);
             setAccessToken('');
             setScreen('upload');
             setHasSeenOnboardingState(false);
          }
        }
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
          <AccountScreen user={user} onLogout={handleLogout} onResetOnboarding={handleResetOnboarding} />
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
