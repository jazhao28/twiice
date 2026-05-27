import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  Dimensions,
  ScrollView,
  Switch,
  Alert,
  ActivityIndicator,
} from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, layout, spacing, NAV_BAR_RESERVATION } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { deleteAccount } from '../services/api';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface AccountProps {
  user: {
    id: string;
    email: string;
    name: string;
    picture?: string;
  } | null;
  onLogout: () => void;
  onDeleteAccount: () => void;
  accessToken: string;
  itemCount: number | null;
}

export default function Account({ user, onLogout, onDeleteAccount, accessToken, itemCount }: AccountProps) {
  const { theme, isDark, toggleTheme } = useTheme();
  const styles = getStyles(theme, isDark);
  const insets = useSafeAreaInsets();
  const [deletingAccount, setDeletingAccount] = useState(false);

  const handleDeleteAccount = () => {
    Alert.alert(
      'Delete Account',
      'This will permanently delete your account and all your closet data. This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Account',
          style: 'destructive',
          onPress: async () => {
            setDeletingAccount(true);
            try {
              await deleteAccount(accessToken);
              onDeleteAccount();
            } catch (error) {
              Alert.alert('Error', error instanceof Error ? error.message : 'Failed to delete account. Please try again.');
              setDeletingAccount(false);
            }
          },
        },
      ]
    );
  };

  if (!user) {
    return (
      <SafeAreaView style={[styles.container, styles.centred]} edges={['top']}>
        <Ionicons name="person-circle-outline" size={64} color={theme.darkGrey} style={{ marginBottom: 16 }} />
        <Text style={styles.guestTitle}>You're browsing as a guest</Text>
        <Text style={styles.guestSub}>
          Sign in to save items, compare your closet, and track your impact.
        </Text>
        <TouchableOpacity style={styles.signInBtn} onPress={onLogout} activeOpacity={0.75}>
          <Text style={styles.signInBtnText}>Sign In</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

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
        <Switch
          value={isDark}
          onValueChange={toggleTheme}
          trackColor={{ false: theme.cardBorder, true: theme.primary }}
          thumbColor="#fff"
        />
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
          {itemCount !== null && (
            <View style={styles.itemCountBadge}>
              <Text style={styles.itemCountText}>{itemCount} {itemCount === 1 ? 'item' : 'items'} in your closet</Text>
            </View>
          )}
        </View>

        {/* ── Settings Buttons ── */}
        <TouchableOpacity
          style={styles.settingBtn}
          activeOpacity={0.75}
          onPress={() => WebBrowser.openBrowserAsync('https://luminous-alfajores-7e591a.netlify.app/#')}
        >
          <Text style={styles.settingBtnText}>About</Text>
          <Ionicons name="chevron-forward" size={20} color={theme.primary} />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.settingBtn}
          activeOpacity={0.75}
          onPress={() => WebBrowser.openBrowserAsync('https://docs.google.com/forms/d/e/1FAIpQLSdxiDiZinS8PokMuJ1pVfT7lfm_2kGn9ZxA-ZnAewR8rjcGZw/viewform?usp=publish-editor')}
        >
          <Text style={styles.settingBtnText}>Feedback</Text>
          <Ionicons name="chevron-forward" size={20} color={theme.primary} />
        </TouchableOpacity>
      </ScrollView>

      {/* ── Footer: Log Out + Delete Account ── */}
      <View style={styles.footer}>
        <TouchableOpacity style={styles.logoutBtn} onPress={onLogout} activeOpacity={0.75}>
          <Text style={styles.logoutBtnText}>Log Out</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.deleteAccountBtn}
          onPress={handleDeleteAccount}
          activeOpacity={0.75}
          disabled={deletingAccount}
        >
          {deletingAccount ? (
            <ActivityIndicator size="small" color={theme.error} />
          ) : (
            <Text style={styles.deleteAccountBtnText}>Delete Account</Text>
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const getStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.background,
    alignItems: 'center',
  },
  centred: {
    justifyContent: 'center',
  },
  guestTitle: {
    fontSize: 20,
    fontFamily: fonts.bold,
    color: theme.primary,
    textAlign: 'center',
    marginBottom: 8,
  },
  guestSub: {
    fontSize: 14,
    fontFamily: fonts.regular,
    color: theme.darkGrey,
    textAlign: 'center',
    paddingHorizontal: 40,
    lineHeight: 20,
    marginBottom: 24,
  },
  signInBtn: {
    width: SCREEN_WIDTH - layout.marginHorizontal * 2,
    height: 56,
    borderRadius: 10,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 4,
    borderBottomColor: theme.primaryDark,
  },
  signInBtnText: {
    fontSize: 16,
    fontFamily: fonts.bold,
    color: theme.textOnPrimary,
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
  darkModeText: {
    fontSize: 14,
    fontFamily: fonts.bold,
    color: theme.primary,
  },
  scrollContent: {
    alignItems: 'center',
    paddingBottom: NAV_BAR_RESERVATION + layout.sectionGap * 2 + 56,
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
  itemCountBadge: {
    marginTop: 12,
    paddingHorizontal: 16,
    paddingVertical: 6,
    backgroundColor: theme.backgroundMuted,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  itemCountText: {
    fontSize: 13,
    fontFamily: fonts.medium,
    color: theme.darkGrey,
  },
  settingBtn: {
    width: SCREEN_WIDTH - layout.marginHorizontal * 2,
    height: 56,
    borderRadius: 10,
    backgroundColor: theme.backgroundMuted,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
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
    gap: 12,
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
  deleteAccountBtn: {
    width: SCREEN_WIDTH - layout.marginHorizontal * 2,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteAccountBtnText: {
    fontSize: 14,
    fontFamily: fonts.medium,
    color: theme.error ?? '#E53E3E',
    textDecorationLine: 'underline',
  },
});
