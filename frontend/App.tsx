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
import { useFonts } from 'expo-font';
import Login from './src/pages/Login';
import Home from './src/pages/Home';
import Closet from './src/pages/Closet';
import Navbar from './src/components/Navbar';
import { getStoredUser, getAccessToken, clearAuth } from './src/utils/authStorage';

type Screen = 'upload' | 'closet' | 'account';

interface User {
  id: string;
  email: string;
  name: string;
  picture?: string;
}

function AccountScreen({ user, onLogout }: { user: User | null; onLogout: () => void }) {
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
    </SafeAreaView>
  );
}

const accountStyles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', paddingHorizontal: 24 },
  title: { fontSize: 28, fontFamily: 'Ubuntu-Bold', color: '#111827', marginTop: 12, marginBottom: 28 },
  card: {
    backgroundColor: '#f9fafb', borderRadius: 20, padding: 28,
    alignItems: 'center', borderWidth: 1, borderColor: '#e5e7eb', marginBottom: 24,
  },
  avatar: { width: 80, height: 80, borderRadius: 40, marginBottom: 16 },
  avatarPlaceholder: {
    width: 80, height: 80, borderRadius: 40, backgroundColor: '#10b981',
    alignItems: 'center', justifyContent: 'center', marginBottom: 16,
  },
  avatarInitial: { fontSize: 32, fontFamily: 'Ubuntu-Bold', color: '#fff' },
  name: { fontSize: 20, fontFamily: 'Ubuntu-Bold', color: '#111827', marginBottom: 6 },
  email: { fontSize: 14, fontFamily: 'Ubuntu-Regular', color: '#6b7280' },
  logoutBtn: {
    backgroundColor: '#fee2e2', borderRadius: 14, paddingVertical: 16,
    alignItems: 'center', borderWidth: 1, borderColor: '#fca5a5',
  },
  logoutText: { fontSize: 15, fontFamily: 'Ubuntu-Bold', color: '#dc2626' },
});

export default function App() {
  const [fontsLoaded] = useFonts({
    'Ubuntu-Light': require('./assets/fonts/Ubuntu/Ubuntu-Light.ttf'),
    'Ubuntu-Regular': require('./assets/fonts/Ubuntu/Ubuntu-Regular.ttf'),
    'Ubuntu-Medium': require('./assets/fonts/Ubuntu/Ubuntu-Medium.ttf'),
    'Ubuntu-Bold': require('./assets/fonts/Ubuntu/Ubuntu-Bold.ttf'),
  });

  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string>('');
  const [screen, setScreen] = useState<Screen>('upload');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    checkAuth();
  }, []);

  const checkAuth = async () => {
    try {
      const [storedUser, storedToken] = await Promise.all([
        getStoredUser(),
        getAccessToken(),
      ]);
      if (storedUser && storedToken) {
        setUser(storedUser);
        setAccessToken(storedToken);
        setIsAuthenticated(true);
      }
    } catch (error) {
      console.error('Auto-login failed:', error);
    } finally {
      setIsLoading(false);
    }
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

  if (isLoading || !fontsLoaded) {
    return (
      <SafeAreaProvider>
        <View style={[styles.container, styles.centerContent]}>
          <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />
          <ActivityIndicator size="large" color="#10b981" />
          <Text style={styles.loadingText}>Loading...</Text>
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
        {/* All screens stay mounted; display:'none' hides without unmounting */}
        <View style={[styles.screen, screen !== 'upload' && styles.hidden]}>
          <Home onGoToCloset={() => setScreen('closet')} accessToken={accessToken} />
        </View>
        <View style={[styles.screen, screen !== 'closet' && styles.hidden]}>
          <Closet user={user} accessToken={accessToken} onLogout={handleLogout} />
        </View>
        <View style={[styles.screen, screen !== 'account' && styles.hidden]}>
          <AccountScreen user={user} onLogout={handleLogout} />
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
    color: '#9ca3af',
    fontSize: 17,
    marginTop: 20,
    fontFamily: 'Ubuntu-Medium',
  },
});
