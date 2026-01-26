import React, { useState, useEffect } from 'react';
import { View, StatusBar, StyleSheet, Alert, ActivityIndicator, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Login from './src/pages/Login';
import Home from './src/pages/Home';
import Closet from './src/pages/Closet';
import Navbar from './src/components/Navbar';
import { getStoredUser, clearAuth } from './src/utils/authStorage';

type Screen = 'upload' | 'closet';

interface User {
  id: string;
  email: string;
  name: string;
  picture?: string;
}

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [screen, setScreen] = useState<Screen>('upload');
  const [isLoading, setIsLoading] = useState(true);

  // Auto-login on app launch
  useEffect(() => {
    checkAuth();
  }, []);

  const checkAuth = async () => {
    try {
      const storedUser = await getStoredUser();
      if (storedUser) {
        setUser(storedUser);
        setIsAuthenticated(true);
        console.log('✅ Auto-login successful:', storedUser.email);
      }
    } catch (error) {
      console.error('❌ Auto-login failed:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLoginSuccess = (userData: User) => {
    setUser(userData);
    setIsAuthenticated(true);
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
            setScreen('upload');
            console.log('✅ User signed out');
          },
        },
      ]
    );
  };

  // Show loading screen while checking auth
  if (isLoading) {
    return (
      <SafeAreaProvider>
        <View style={[styles.container, styles.centerContent]}>
          <StatusBar barStyle="light-content" backgroundColor="#112e19" />
          <ActivityIndicator size="large" color="#58cc02" />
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
          <StatusBar barStyle="light-content" backgroundColor="#112e19" />
          <Login onLoginSuccess={handleLoginSuccess} />
        </View>
      </SafeAreaProvider>
    );
  }

  // Show main app after authentication
  return (
    <SafeAreaProvider>
      <View style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor="#112e19" />
        {screen === 'upload' ? (
          <Home onGoToCloset={() => setScreen('closet')} />
        ) : (
          <Closet user={user} onLogout={handleLogout} />
        )}
        <Navbar activeScreen={screen} onChangeScreen={setScreen} />
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#112e19',
  },
  centerContent: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: '#9ca3af',
    fontSize: 16,
    marginTop: 16,
  },
});

