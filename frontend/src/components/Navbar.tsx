import React from 'react';
import { View, TouchableOpacity, Text, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

type Screen = 'upload' | 'closet' | 'account';

interface NavbarProps {
  activeScreen: Screen;
  onChangeScreen: (screen: Screen) => void;
}

const BAR_HEIGHT  = 64;
const CIRCLE_SIZE = 75;
const PEEK        = 16; // how many px the circle peeks above the bar

export default function Navbar({ activeScreen, onChangeScreen }: NavbarProps) {
  const scanActive    = activeScreen === 'upload';
  const closetActive  = activeScreen === 'closet';
  const profileActive = activeScreen === 'account';

  return (
    <View style={styles.wrapper}>

      {/* Scan circle — rendered first so it sits above the bar via zIndex */}
      <View style={styles.scanCircleRow} pointerEvents="box-none">
        <TouchableOpacity
          style={styles.scanCircle}
          onPress={() => onChangeScreen('upload')}
          activeOpacity={0.85}
        >
          <Ionicons name="scan" size={24} color="#fff" />
        </TouchableOpacity>
      </View>

      {/* Bar */}
      <View style={styles.bar}>
        <TouchableOpacity
          style={styles.tab}
          onPress={() => onChangeScreen('closet')}
          activeOpacity={0.7}
        >
          <Ionicons
            name={closetActive ? 'shirt' : 'shirt-outline'}
            size={22}
            color={closetActive ? '#10b981' : '#9ca3af'}
          />
          <Text style={[styles.label, closetActive && styles.labelActive]}>Closet</Text>
        </TouchableOpacity>

        {/* Gap aligned with the circle above */}
        <View style={styles.scanSlot} />

        <TouchableOpacity
          style={styles.tab}
          onPress={() => onChangeScreen('account')}
          activeOpacity={0.7}
        >
          <Ionicons
            name={profileActive ? 'person' : 'person-outline'}
            size={22}
            color={profileActive ? '#10b981' : '#9ca3af'}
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
    paddingHorizontal: 20,
  },

  /* Circle sits above the bar; negative marginBottom pulls bar up so
     only PEEK px of the circle remain visible above the bar top edge. */
  scanCircleRow: {
    alignItems: 'center',
    marginBottom: -(CIRCLE_SIZE - PEEK),
    zIndex: 20,
  },
  scanCircle: {
    width: CIRCLE_SIZE,
    height: CIRCLE_SIZE,
    borderRadius: CIRCLE_SIZE / 2,
    backgroundColor: '#10b981',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: '#ffffff',
  },

  /* Bar */
  bar: {
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    borderRadius: BAR_HEIGHT / 2,
    height: BAR_HEIGHT,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 8,
  },
  scanSlot: {
    width: CIRCLE_SIZE + 8,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  label: {
    fontSize: 11,
    fontFamily: 'Ubuntu-Medium',
    color: '#9ca3af',
  },
  labelActive: {
    color: '#10b981',
  },
});
