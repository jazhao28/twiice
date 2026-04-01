import React from 'react';
import { View, TouchableOpacity, Text, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts } from '../theme';

type Screen = 'upload' | 'closet' | 'account';

interface NavbarProps {
  activeScreen: Screen;
  onChangeScreen: (screen: Screen) => void;
}

const BAR_HEIGHT = 64;

export default function Navbar({ activeScreen, onChangeScreen }: NavbarProps) {
  const scanActive    = activeScreen === 'upload';
  const closetActive  = activeScreen === 'closet';
  const profileActive = activeScreen === 'account';

  return (
    <View style={styles.wrapper}>
      <View style={styles.bar}>
        <TouchableOpacity
          style={styles.tab}
          onPress={() => onChangeScreen('upload')}
          activeOpacity={0.7}
        >
          <Ionicons
            name={scanActive ? 'scan' : 'scan-outline'}
            size={22}
            color={scanActive ? colors.primary : colors.darkGrey}
          />
          <Text style={[styles.label, scanActive && styles.labelActive]}>Scan</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.tab}
          onPress={() => onChangeScreen('closet')}
          activeOpacity={0.7}
        >
          <Ionicons
            name={closetActive ? 'shirt' : 'shirt-outline'}
            size={22}
            color={closetActive ? colors.primary : colors.darkGrey}
          />
          <Text style={[styles.label, closetActive && styles.labelActive]}>Closet</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.tab}
          onPress={() => onChangeScreen('account')}
          activeOpacity={0.7}
        >
          <Ionicons
            name={profileActive ? 'person' : 'person-outline'}
            size={22}
            color={profileActive ? colors.primary : colors.darkGrey}
          />
          <Text style={[styles.label, profileActive && styles.labelActive]}>Profile</Text>
        </TouchableOpacity>
      </View>

      <SafeAreaView edges={['bottom']} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    paddingHorizontal: 24,
  },
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.background,
    borderRadius: BAR_HEIGHT / 2,
    height: BAR_HEIGHT,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 8,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  label: {
    fontSize: 12,
    fontFamily: fonts.medium,
    color: colors.darkGrey,
  },
  labelActive: {
    color: colors.primary,
  },
});
