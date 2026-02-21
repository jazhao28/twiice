import React, { useState, useEffect } from 'react';
import { View, StatusBar, StyleSheet, Alert, ActivityIndicator, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import Login from './src/pages/Login';
import Home from './src/pages/Home';
import Closet from './src/pages/Closet';
import Navbar from './src/components/Navbar';
import { getStoredUser, getAccessToken, clearAuth } from './src/utils/authStorage';

type Screen = 'upload' | 'closet';

interface User {
  id: string;
  email: string;
  name: string;
  picture?: string;
}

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

  // Auto-login on app launch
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
        console.log('Auto-login successful:', storedUser.email);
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
    // Token is already saved in storage by Login component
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
            console.log('User signed out');
          },
        },
      ]
    );
  };

  // Show loading screen while checking auth or loading fonts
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

  // Show login screen if not authenticated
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

  // Show main app after authentication
  return (
    <SafeAreaProvider>
      <View style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />
        {screen === 'upload' ? (
          <Home onGoToCloset={() => setScreen('closet')} accessToken={accessToken} />
        ) : (
          <Closet user={user} accessToken={accessToken} onLogout={handleLogout} />
        )}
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

