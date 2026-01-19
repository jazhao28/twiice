import React, { useState } from 'react';
import { View, StatusBar, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Home from './src/pages/Home';
import Closet from './src/pages/Closet';
import Navbar from './src/components/Navbar';

type Screen = 'upload' | 'closet';

export default function App() {
  const [screen, setScreen] = useState<Screen>('upload');

  return (
    <SafeAreaProvider>
      <View style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor="#112e19" />
        {screen === 'upload' ? (
          <Home onGoToCloset={() => setScreen('closet')} />
        ) : (
          <Closet />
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
});

