import React, { useRef, useEffect } from 'react';
import { View, TouchableOpacity, Text, StyleSheet, Image, Dimensions, Animated } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { fonts } from '../theme';
import { useTheme } from '../context/ThemeContext';

type Screen = 'upload' | 'closet' | 'account';

interface NavbarProps {
  activeScreen: Screen;
  onChangeScreen: (screen: Screen) => void;
}

function navBarBottomPadding(insetBottom: number): number {
  if (insetBottom <= 0) return 6;
  if (insetBottom < 16) return Math.max(insetBottom, 6);
  return Math.max(Math.round(insetBottom * 0.45), 10);
}

export default function Navbar({ activeScreen, onChangeScreen }: NavbarProps) {
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const insets = useSafeAreaInsets();

  const scanActive    = activeScreen === 'upload';
  const closetActive  = activeScreen === 'closet';
  const profileActive = activeScreen === 'account';

  const scanScale    = useRef(new Animated.Value(scanActive    ? 1 : 0.88)).current;
  const closetScale  = useRef(new Animated.Value(closetActive  ? 1 : 0.88)).current;
  const accountScale = useRef(new Animated.Value(profileActive ? 1 : 0.88)).current;

  useEffect(() => {
    const spring = (anim: Animated.Value, active: boolean) =>
      Animated.spring(anim, { toValue: active ? 1 : 0.88, useNativeDriver: true, tension: 280, friction: 20 }).start();
    spring(scanScale,    activeScreen === 'upload');
    spring(closetScale,  activeScreen === 'closet');
    spring(accountScale, activeScreen === 'account');
  }, [activeScreen, scanScale, closetScale, accountScale]);

  const handlePress = (screen: Screen) => {
    Haptics.selectionAsync();
    onChangeScreen(screen);
  };

  return (
    <View style={[styles.wrapper, { paddingBottom: navBarBottomPadding(insets.bottom) }]}>
      <View style={styles.bar}>
        <TouchableOpacity
          style={[styles.tab, scanActive && styles.tabActive]}
          onPress={() => handlePress('upload')}
          activeOpacity={0.8}
        >
          <Animated.View style={[styles.tabInner, { transform: [{ scale: scanScale }] }]}>
            <Image
              source={scanActive ? require('../../assets/icons/camera_active.png') : require('../../assets/icons/camera_inactive.png')}
              style={[styles.icon, { tintColor: scanActive ? theme.textOnPrimary : theme.primary }]}
              resizeMode="contain"
            />
            <Text style={[styles.label, scanActive && styles.labelActive]}>Scan</Text>
          </Animated.View>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tab, closetActive && styles.tabActive]}
          onPress={() => handlePress('closet')}
          activeOpacity={0.8}
        >
          <Animated.View style={[styles.tabInner, { transform: [{ scale: closetScale }] }]}>
            <Image
              source={closetActive ? require('../../assets/icons/hanger_active.png') : require('../../assets/icons/hanger_inactive.png')}
              style={[styles.icon, { tintColor: closetActive ? theme.textOnPrimary : theme.primary }]}
              resizeMode="contain"
            />
            <Text style={[styles.label, closetActive && styles.labelActive]}>Closet</Text>
          </Animated.View>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tab, profileActive && styles.tabActive]}
          onPress={() => handlePress('account')}
          activeOpacity={0.8}
        >
          <Animated.View style={[styles.tabInner, { transform: [{ scale: accountScale }] }]}>
            <Image
              source={profileActive ? require('../../assets/icons/profile_active.png') : require('../../assets/icons/profile_inactive.png')}
              style={[styles.icon, { transform: [{ scale: 0.8 }], tintColor: profileActive ? theme.textOnPrimary : theme.primary }]}
              resizeMode="contain"
            />
            <Text style={[styles.label, profileActive && styles.labelActive]}>Profile</Text>
          </Animated.View>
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
    height: 64,
    borderRadius: 88.06,
    borderWidth: 2,
    borderColor: theme.primary,
    padding: 3,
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
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 88.06,
  },
  tabActive: {
    backgroundColor: theme.primary,
  },
  tabInner: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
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
    textAlign: 'center',
  },
  labelActive: {
    color: theme.textOnPrimary,
  },
});
