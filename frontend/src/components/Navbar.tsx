import React from 'react';
import { View, TouchableOpacity, Text, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { colors, fonts } from '../theme';

type Screen = 'upload' | 'closet' | 'account';

interface NavbarProps {
  activeScreen: Screen;
  onChangeScreen: (screen: Screen) => void;
}

export default function Navbar({ activeScreen, onChangeScreen }: NavbarProps) {
  const scanActive    = activeScreen === 'upload';
  const closetActive  = activeScreen === 'closet';
  const profileActive = activeScreen === 'account';

  return (
    <View style={styles.wrapper}>
      <View style={styles.bar}>
        <TouchableOpacity
          style={[styles.tab, scanActive && styles.tabActive]}
          onPress={() => onChangeScreen('upload')}
          activeOpacity={0.7}
        >
          <Feather
            name="camera"
            size={22}
            color={scanActive ? '#FFFFFF' : colors.primary}
            style={styles.icon}
          />
          <Text style={[styles.label, scanActive && styles.labelActive]}>Scan</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tab, closetActive && styles.tabActive]}
          onPress={() => onChangeScreen('closet')}
          activeOpacity={0.7}
        >
          <MaterialCommunityIcons
            name="hanger"
            size={24}
            color={closetActive ? '#FFFFFF' : colors.primary}
            style={styles.icon}
          />
          <Text style={[styles.label, closetActive && styles.labelActive]}>Closet</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tab, profileActive && styles.tabActive]}
          onPress={() => onChangeScreen('account')}
          activeOpacity={0.7}
        >
          <Feather
            name="user"
            size={22}
            color={profileActive ? '#FFFFFF' : colors.primary}
            style={styles.icon}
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
    alignItems: 'center',
    paddingBottom: 8,
  },
  bar: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    width: 354,
    height: 64, // Increased height
    borderRadius: 88.06,
    borderWidth: 2,
    borderColor: colors.primary,
    padding: 3, // Reduced padding so active pill takes more space
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 8,
  },
  tab: {
    flex: 1,
    height: '100%',
    alignItems: 'center', // Back to column
    justifyContent: 'center',
    borderRadius: 88.06, // Large pill shaped
    gap: 2,
  },
  tabActive: {
    backgroundColor: colors.primary,
  },
  icon: {
    // Drop resizeMode, it's for Image. 
    // width/height not strictly necessary for vector icons, handled by 'size'
  },
  label: {
    fontSize: 10, // Slightly smaller text since they're thin
    fontFamily: fonts.medium,
    color: colors.primary,
    marginTop: 0,
  },
  labelActive: {
    color: '#FFFFFF',
  },
});
