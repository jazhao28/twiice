import React from 'react';
import { View, TouchableOpacity, Text, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

type Screen = 'upload' | 'closet' | 'account';

interface NavbarProps {
  activeScreen: Screen;
  onChangeScreen: (screen: Screen) => void;
}

const TABS: {
  screen: Screen;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconActive: keyof typeof Ionicons.glyphMap;
}[] = [
  { screen: 'upload',  label: 'Scan',    icon: 'scan-outline',   iconActive: 'scan'          },
  { screen: 'closet',  label: 'Closet',  icon: 'shirt-outline',  iconActive: 'shirt'         },
  { screen: 'account', label: 'Profile', icon: 'person-outline', iconActive: 'person'        },
];

export default function Navbar({ activeScreen, onChangeScreen }: NavbarProps) {
  return (
    <View style={styles.wrapper}>
      <View style={styles.bar}>
        {TABS.map((tab) => {
          const active = activeScreen === tab.screen;
          return (
            <TouchableOpacity
              key={tab.screen}
              style={styles.tab}
              onPress={() => onChangeScreen(tab.screen)}
              activeOpacity={0.7}
            >
              <Ionicons
                name={active ? tab.iconActive : tab.icon}
                size={22}
                color={active ? '#10b981' : '#9ca3af'}
              />
              <Text style={[styles.label, active && styles.labelActive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <SafeAreaView edges={['bottom']} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    paddingHorizontal: 20,
  },
  bar: {
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    borderRadius: 32,
    height: 64,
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
    fontSize: 11,
    fontFamily: 'Ubuntu-Medium',
    color: '#9ca3af',
  },
  labelActive: {
    color: '#10b981',
  },
});
