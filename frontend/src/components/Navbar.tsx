import React from 'react';
import { View, TouchableOpacity, Image, Text, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type Screen = 'upload' | 'closet';

interface NavbarProps {
  activeScreen: Screen;
  onChangeScreen: (screen: Screen) => void;
}

export default function Navbar({ activeScreen, onChangeScreen }: NavbarProps) {
  return (
    <View style={styles.wrapper}>
      <SafeAreaView edges={['bottom']}>
        <View style={styles.container}>
          <TouchableOpacity
            style={[
              styles.tabButton,
              activeScreen === 'upload' && styles.tabButtonActive
            ]}
            onPress={() => onChangeScreen('upload')}
            activeOpacity={0.7}
          >
            <Image
              source={require('../../assets/scan.png')}
              style={[styles.icon, activeScreen === 'upload' && styles.iconActive]}
              resizeMode="contain"
            />
            <Text style={[styles.label, activeScreen === 'upload' && styles.labelActive]}>Scan</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.tabButton,
              activeScreen === 'closet' && styles.tabButtonActive
            ]}
            onPress={() => onChangeScreen('closet')}
            activeOpacity={0.7}
          >
            <Image
              source={require('../../assets/hanger.png')}
              style={[styles.icon, activeScreen === 'closet' && styles.iconActive]}
              resizeMode="contain"
            />
            <Text style={[styles.label, activeScreen === 'closet' && styles.labelActive]}>Closet</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
  },
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 60,
    marginBottom: 0,
    borderRadius: 32,
    backgroundColor: '#10b981',
    padding: 6,
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 28,
    gap: 4,
  },
  tabButtonActive: {
    backgroundColor: '#ffffff',
  },
  icon: {
    width: 24,
    height: 24,
    tintColor: '#ffffff',
  },
  iconActive: {
    tintColor: '#10b981',
  },
  label: {
    fontSize: 11,
    fontFamily: 'Ubuntu-Medium',
    color: '#ffffff',
  },
  labelActive: {
    color: '#10b981',
  },
});
