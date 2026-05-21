import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  Dimensions,
  ScrollView,
  Linking,
  Alert,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, layout, spacing, NAV_BAR_RESERVATION } from '../theme';
import { useTheme } from '../context/ThemeContext';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface AccountProps {
  user: {
    id: string;
    email: string;
    name: string;
    picture?: string;
  } | null;
  onLogout: () => void;
}

export default function Account({ user, onLogout }: AccountProps) {
  const { theme, isDark, toggleTheme } = useTheme();
  const styles = getStyles(theme);
  const insets = useSafeAreaInsets();

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* ── Header ── */}
      <View
        style={[
          styles.header,
          { marginTop: Math.max(0, layout.marginTop - insets.top) },
        ]}
      >
        <Text style={styles.title}>Account</Text>
        <View style={styles.darkModeRow}>
          <TouchableOpacity 
            onPress={toggleTheme} 
            activeOpacity={1}
          >
            <Image 
              source={isDark ? require('../../assets/icons/dark_mode.png') : require('../../assets/icons/light_mode.png')} 
              style={{ width: 48, height: 48 }} 
              resizeMode="contain" 
            />
          </TouchableOpacity>
          <View style={styles.darkModeTextContainer}>
            <Text style={styles.darkModeText}>Dark Mode</Text>
          </View>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* ── Profile Info ── */}
        <View style={styles.profileBox}>
          {user?.picture ? (
            <Image source={{ uri: user.picture }} style={styles.avatar} />
          ) : (
            <View style={styles.avatarPlaceholder}>
              <Text style={styles.avatarInitial}>
                {user?.name?.[0]?.toUpperCase() ?? '?'}
              </Text>
            </View>
          )}
          <Text style={styles.nameText}>{user?.name ?? 'User Name'}</Text>
          <Text style={styles.emailText}>{user?.email ?? 'user@example.com'}</Text>
        </View>

        {/* ── Settings Buttons ── */}
        <TouchableOpacity style={styles.settingBtn} activeOpacity={1}>
          <Text style={styles.settingBtnText}>About</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.settingBtn}
          activeOpacity={1}
          onPress={() => Linking.openURL('https://docs.google.com/forms/d/e/1FAIpQLSdxiDiZinS8PokMuJ1pVfT7lfm_2kGn9ZxA-ZnAewR8rjcGZw/viewform?usp=publish-editor').catch(() => Alert.alert('Error', 'Could not open feedback form.'))}
        >
          <Text style={styles.settingBtnText}>Feedback</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* ── Log Out Button at Bottom ── */}
      <View style={styles.footer}>
        <TouchableOpacity style={styles.logoutBtn} onPress={onLogout} activeOpacity={1}>
          <Text style={styles.logoutBtnText}>Log Out</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const getStyles = (theme: any) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.background,
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: SCREEN_WIDTH - layout.marginHorizontal * 2,
    marginBottom: layout.sectionGap * 2,
  },
  title: {
    fontSize: 24,
    fontFamily: fonts.bold,
    color: theme.primary,
    width: 130,
  },
  darkModeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  darkModeTextContainer: {
    width: 69,
    height: 16,
    justifyContent: 'center',
  },
  darkModeText: {
    fontSize: 14,
    fontFamily: fonts.bold,
    color: theme.primary,
    textAlign: 'center',
    lineHeight: 16,
  },
  scrollContent: {
    alignItems: 'center',
    paddingBottom: NAV_BAR_RESERVATION + layout.sectionGap * 2,
  },
  profileBox: {
    alignItems: 'center',
    marginBottom: layout.sectionGap * 2,
  },
  avatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  avatarPlaceholder: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  avatarInitial: {
    fontSize: 40,
    fontFamily: fonts.bold,
    color: theme.textOnPrimary,
  },
  nameText: {
    fontSize: 24,
    fontFamily: fonts.bold,
    color: theme.primary,
    marginBottom: layout.gridGap,
  },
  emailText: {
    fontSize: 14,
    fontFamily: fonts.regular,
    color: theme.textSecondary,
  },
  settingBtn: {
    width: SCREEN_WIDTH - layout.marginHorizontal * 2,
    height: 56,
    borderRadius: 10,
    backgroundColor: theme.backgroundMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: layout.sectionGap,
    borderBottomWidth: 4,
    borderBottomColor: theme.cardBorder,
  },
  settingBtnText: {
    fontSize: 16,
    fontFamily: fonts.bold,
    color: theme.primary,
  },
  footer: {
    position: 'absolute',
    bottom: NAV_BAR_RESERVATION + layout.sectionGap,
    width: '100%',
    alignItems: 'center',
  },
  logoutBtn: {
    width: SCREEN_WIDTH - layout.marginHorizontal * 2,
    height: 56,
    borderRadius: 10,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 4,
    borderBottomColor: theme.primaryDark,
  },
  logoutBtnText: {
    fontSize: 16,
    fontFamily: fonts.bold,
    color: theme.textOnPrimary,
  },
});
