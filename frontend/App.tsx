import React, { useState } from 'react';
import { View, StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Home from './src/pages/Home';
import Closet from './src/pages/Closet';
import Navbar from './src/components/Navbar';

type Screen = 'upload' | 'closet';

export default function App() {
  const [screen, setScreen] = useState<Screen>('upload');

  return (
    <SafeAreaProvider>
      <View className="flex-1 bg-white">
        <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />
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

