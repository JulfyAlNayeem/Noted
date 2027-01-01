import { Link, useRouter } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/providers/auth-provider';
import { useAppTheme, themeOptions } from '@/providers/theme-provider';
import type { ThemeName } from '@/providers/theme-provider';

interface NoteHeaderProps {
  archived: boolean;
  onError: (message: string) => void;
  onExport: () => void;
  onImport: () => void;
}

export function NoteHeader({ archived, onError, onExport, onImport }: NoteHeaderProps) {
  const { logout, user } = useAuth();
  const { colors, setTheme, theme } = useAppTheme();
  const router = useRouter();
  const [showThemes, setShowThemes] = useState(false);

  async function handleLogout() {
    try {
      await logout();
      router.replace('/login');
    } catch {
      onError('Unable to sign out. Please try again.');
    }
  }

  async function handleThemeChange(nextTheme: ThemeName) {
    try {
      await setTheme(nextTheme);
      setShowThemes(false);
    } catch {
      onError('Could not save your theme preference.');
    }
  }

  return (
    <>
      <SafeAreaView
        edges={['top']}
        style={[styles.safeArea, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        <View style={styles.header}>
          <Link href="/" asChild>
            <Pressable accessibilityRole="link" style={styles.brand}>
              <View style={[styles.brandMark, { backgroundColor: colors.primary }]}>
                <Text style={styles.brandLetter}>N</Text>
              </View>
              <Text style={[styles.brandName, { color: colors.text }]}>Noted</Text>
            </Pressable>
          </Link>

          <View style={styles.nav}>
            <Link href="/" asChild>
              <Pressable
                accessibilityRole="link"
                style={[
                  styles.navButton,
                  !archived && { backgroundColor: colors.primaryLight },
                ]}>
                <Text style={{ color: !archived ? colors.primary : colors.muted }}>Notes</Text>
              </Pressable>
            </Link>
            <Link href="/archived" asChild>
              <Pressable
                accessibilityRole="link"
                style={[
                  styles.navButton,
                  archived && { backgroundColor: colors.primaryLight },
                ]}>
                <Text style={{ color: archived ? colors.primary : colors.muted }}>Archive</Text>
              </Pressable>
            </Link>
          </View>

          <View style={styles.account}>
            <Pressable
              accessibilityRole="button"
              onPress={onExport}
              style={[styles.iconButton, { borderColor: colors.border }]}>
              <Text style={{ color: colors.text }}>Export</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={onImport}
              style={[styles.iconButton, { borderColor: colors.border }]}>
              <Text style={{ color: colors.text }}>Import</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setShowThemes(true)}
              style={[styles.iconButton, { borderColor: colors.border }]}>
              <Text style={{ color: colors.text }}>Theme</Text>
            </Pressable>
            <Text numberOfLines={1} style={[styles.username, { color: colors.muted }]}>
              {user?.name}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={handleLogout}
              style={[styles.iconButton, { borderColor: colors.border }]}>
              <Text style={{ color: colors.error }}>Sign out</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>

      <Modal
        animationType="fade"
        onRequestClose={() => setShowThemes(false)}
        transparent
        visible={showThemes}>
        <View style={styles.overlay}>
          <View style={[styles.themeDialog, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.themeHeading}>
              <Text style={[styles.themeTitle, { color: colors.text }]}>Choose a theme</Text>
              <Pressable accessibilityRole="button" onPress={() => setShowThemes(false)}>
                <Text style={{ color: colors.muted }}>Close</Text>
              </Pressable>
            </View>
            {themeOptions.map((option) => (
              <Pressable
                accessibilityRole="button"
                key={option.value}
                onPress={() => void handleThemeChange(option.value)}
                style={[
                  styles.themeOption,
                  { borderColor: colors.border },
                  theme === option.value && { backgroundColor: colors.primaryLight },
                ]}>
                <Text style={{ color: theme === option.value ? colors.primary : colors.text }}>
                  {option.label}
                </Text>
                {theme === option.value && <Text style={{ color: colors.primary }}>Selected</Text>}
              </Pressable>
            ))}
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    borderBottomWidth: 1,
  },
  header: {
    minHeight: 64,
    width: '100%',
    maxWidth: 1180,
    alignSelf: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  brandMark: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandLetter: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '700',
  },
  brandName: {
    fontSize: 19,
    fontWeight: '700',
  },
  nav: {
    flexDirection: 'row',
    gap: 6,
  },
  navButton: {
    minHeight: 38,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  account: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  username: {
    maxWidth: 110,
    fontSize: 13,
  },
  iconButton: {
    minHeight: 36,
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
  },
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)',
    padding: 20,
  },
  themeDialog: {
    width: '100%',
    maxWidth: 400,
    borderWidth: 1,
    borderRadius: 16,
    padding: 18,
    gap: 8,
  },
  themeHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  themeTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  themeOption: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});
