import React from 'react';
import { View, TouchableOpacity, Text, StyleSheet, Image, Dimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts } from '../theme';
import { useTheme } from '../context/ThemeContext';

type Screen = 'upload' | 'closet' | 'account';

interface NavbarProps {
  activeScreen: Screen;
  onChangeScreen: (screen: Screen) => void;
}

/** Sit the pill closer to the home edge while keeping a minimum touch margin */
function navBarBottomPadding(insetBottom: number): number {
  if (insetBottom <= 0) return 6;
  if (insetBottom < 16) return Math.max(insetBottom, 6);
  // Notched phones: use part of the safe area so the bar reads visually lower
  return Math.max(Math.round(insetBottom * 0.45), 10);
}

export default function Navbar({ activeScreen, onChangeScreen }: NavbarProps) {
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const insets = useSafeAreaInsets();
  
  const scanActive    = activeScreen === 'upload';
  const closetActive  = activeScreen === 'closet';
  const profileActive = activeScreen === 'account';

  return (
    <View style={[styles.wrapper, { paddingBottom: navBarBottomPadding(insets.bottom) }]}>
      <View style={styles.bar}>
        <TouchableOpacity
          style={[styles.tab, scanActive && styles.tabActive]}
          onPress={() => onChangeScreen('upload')}
          activeOpacity={1}
        >
          <Image
            source={scanActive ? require('../../assets/icons/camera_active.png') : require('../../assets/icons/camera_inactive.png')}
            style={[styles.icon, { tintColor: scanActive ? theme.textOnPrimary : theme.primary }]}
            resizeMode="contain"
          />
          <Text style={[styles.label, scanActive && styles.labelActive]}>Scan</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tab, closetActive && styles.tabActive]}
          onPress={() => onChangeScreen('closet')}
          activeOpacity={1}
        >
          <Image
            source={closetActive ? require('../../assets/icons/hanger_active.png') : require('../../assets/icons/hanger_inactive.png')}
            style={[styles.icon, { tintColor: closetActive ? theme.textOnPrimary : theme.primary }]}
            resizeMode="contain"
          />
          <Text style={[styles.label, closetActive && styles.labelActive]}>Closet</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tab, profileActive && styles.tabActive]}
          onPress={() => onChangeScreen('account')}
          activeOpacity={1}
        >
          <Image
            source={profileActive ? require('../../assets/icons/profile_active.png') : require('../../assets/icons/profile_inactive.png')}
            style={[styles.icon, { transform: [{ scale: 0.8 }], tintColor: profileActive ? theme.textOnPrimary : theme.primary }]}
            resizeMode="contain"
          />
          <Text style={[styles.label, profileActive && styles.labelActive]}>Profile</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const SCREEN_WIDTH = Dimensions.get('window').width;

const getStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  wrapper: {
    alignItems: 'center',
  },
  bar: {
    flexDirection: 'row',
    backgroundColor: theme.background,
    width: SCREEN_WIDTH - 40,
    height: 64, // Increased height
    borderRadius: 88.06,
    borderWidth: 2,
    borderColor: theme.primary,
    padding: 3, // Reduced padding so active pill takes more space
    alignItems: 'center',
    shadowColor: isDark ? 'transparent' : '#000',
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
    backgroundColor: theme.primary,
  },
  icon: {
    width: 28.18,
    height: 28.18,
  },
  label: {
    fontSize: 12.33,
    fontFamily: fonts.regular,
    lineHeight: 14.09,
    color: theme.primary,
    marginTop: 2,
    textAlign: 'center',
  },
  labelActive: {
    color: theme.textOnPrimary,
  },
});
