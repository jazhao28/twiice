import React from 'react';
import { View, TouchableOpacity, Image, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, spacing } from '../theme';

type Screen = 'upload' | 'closet';

interface NavbarProps {
  activeScreen: Screen;
  onChangeScreen: (screen: Screen) => void;
}

export default function Navbar({ activeScreen, onChangeScreen }: NavbarProps) {
  return (
    <View style={styles.container}>
      <SafeAreaView edges={['bottom']}>
        <View style={styles.navContent}>
          <TouchableOpacity
            style={styles.tabButton}
            onPress={() => onChangeScreen('upload')}
            activeOpacity={0.7}
          >
            <View style={[
              styles.iconContainer,
              activeScreen === 'upload' && styles.iconContainerActive
            ]}>
              <Image
                source={require('../../assets/scan.png')}
                style={[
                  styles.icon,
                  { tintColor: activeScreen === 'upload' ? colors.primary : colors.grayDark }
                ]}
                resizeMode="contain"
              />
            </View>
          </TouchableOpacity>
          
          <TouchableOpacity
            style={styles.tabButton}
            onPress={() => onChangeScreen('closet')}
            activeOpacity={0.7}
          >
            <View style={[
              styles.iconContainer,
              activeScreen === 'closet' && styles.iconContainerActive
            ]}>
              <Image
                source={require('../../assets/hanger.png')}
                style={[
                  styles.icon,
                  { tintColor: activeScreen === 'closet' ? colors.primary : colors.grayDark }
                ]}
                resizeMode="contain"
              />
            </View>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.background,
    borderTopWidth: 1,
    borderTopColor: colors.card,
  },
  navContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: spacing.md,
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
  },
  iconContainer: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconContainerActive: {
    backgroundColor: colors.card,
    borderWidth: 3,
    borderColor: colors.primary,
  },
  icon: {
    width: 32,
    height: 32,
  },
});
