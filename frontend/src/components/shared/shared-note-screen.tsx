import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getAuthErrorMessage, shareApi, type SharedNoteRecord } from '@/lib/api';
import { decrypt, hashKey, importShareKey } from '@/lib/encryption';
import { useAuth } from '@/providers/auth-provider';
import { useAppTheme, type AppColors } from '@/providers/theme-provider';

interface UnlockedNote {
  title: string;
  content: string;
}

function formatUpdatedAt(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString();
}

export function SharedNoteScreen() {
  const { shareId: routeShareId } = useLocalSearchParams<{ shareId: string }>();
  const shareId = Array.isArray(routeShareId) ? routeShareId[0] : routeShareId;
  const router = useRouter();
  const { user } = useAuth();
  const { colors } = useAppTheme();
  const [note, setNote] = useState<SharedNoteRecord | null>(null);
  const [unlockedNote, setUnlockedNote] = useState<UnlockedNote | null>(null);
  const [shareKey, setShareKey] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function fetchNote() {
      if (!shareId) {
        setError('This share link is missing its note identifier.');
        setIsLoading(false);
        return;
      }

      try {
        const sharedNote = await shareApi.getSharedNote(shareId);
        if (active) {
          setNote(sharedNote);
        }
      } catch (fetchError: unknown) {
        if (active) {
          setError(getAuthErrorMessage(fetchError, 'Note not found or access denied.'));
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void fetchNote();
    return () => {
      active = false;
    };
  }, [shareId]);

  async function handleUnlock() {
    if (!note || !shareId) {
      return;
    }

    Keyboard.dismiss();
    setError(null);
    setIsUnlocking(true);
    try {
      const verifier = await hashKey(shareKey.trim());
      const verification = await shareApi.verifyShareKey(shareId, verifier);
      if (!verification.valid) {
        throw new Error('Invalid encryption key. Please check and try again.');
      }

      const key = await importShareKey(shareKey.trim());
      const [title, content] = await Promise.all([
        decrypt(note.encryptedTitle, note.ivTitle ?? note.iv, key),
        decrypt(note.encryptedContent, note.ivContent ?? note.iv, key),
      ]);
      setUnlockedNote({ title, content });
    } catch (unlockError: unknown) {
      setError(
        getAuthErrorMessage(unlockError, 'Invalid encryption key. Please check and try again.'),
      );
    } finally {
      setIsUnlocking(false);
    }
  }

  function goToApp() {
    router.replace(user ? '/' : '/login');
  }

  if (isLoading) {
    return (
      <SafeAreaView style={[styles.centered, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.primary} size="large" />
        <Text style={{ color: colors.muted }}>Loading shared note...</Text>
      </SafeAreaView>
    );
  }

  if (!note) {
    return (
      <SafeAreaView style={[styles.centered, { backgroundColor: colors.background }]}>
        <View style={[styles.errorCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.largeMark, { color: colors.error }]}>!</Text>
          <Text style={[styles.title, { color: colors.text }]}>Note not found</Text>
          <Text style={[styles.description, { color: colors.muted }]}>
            {error ?? 'This link may have expired or the note was removed.'}
          </Text>
          <PrimaryButton label="Open Noted" onPress={goToApp} colors={colors} />
        </View>
      </SafeAreaView>
    );
  }

  if (!unlockedNote) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.flex}>
          <ScrollView contentContainerStyle={styles.centerContent} keyboardShouldPersistTaps="handled">
            <View style={[styles.unlockCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={[styles.lockIcon, { backgroundColor: colors.primaryLight }]}>
                <Text style={[styles.lockGlyph, { color: colors.primary }]}>◆</Text>
              </View>
              <Text style={[styles.title, { color: colors.text }]}>Encrypted note</Text>
              <Text style={[styles.description, { color: colors.muted }]}>
                Enter the key provided by the person who shared this note.
              </Text>

              <TextInput
                accessibilityLabel="Shared note encryption key"
                autoCapitalize="none"
                autoComplete="off"
                onChangeText={(value) => {
                  setShareKey(value);
                  setError(null);
                }}
                onSubmitEditing={handleUnlock}
                placeholder="Encryption key"
                placeholderTextColor={colors.muted}
                returnKeyType="done"
                secureTextEntry
                selectionColor={colors.primary}
                style={[
                  styles.input,
                  { backgroundColor: colors.input, borderColor: colors.border, color: colors.text },
                ]}
                value={shareKey}
              />

              {error && (
                <Text accessibilityRole="alert" style={[styles.error, { color: colors.error }]}>
                  {error}
                </Text>
              )}

              <PrimaryButton
                disabled={isUnlocking || !shareKey.trim()}
                label={isUnlocking ? 'Unlocking...' : 'Unlock note'}
                onPress={() => void handleUnlock()}
                colors={colors}
                loading={isUnlocking}
              />
              <Text style={[styles.description, styles.hint, { color: colors.muted }]}>
                The link alone cannot decrypt the note. Keep the key private.
              </Text>
              <Pressable accessibilityRole="button" onPress={goToApp} style={styles.openAppButton}>
                <Text style={{ color: colors.primary }}>Open Noted</Text>
              </Pressable>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <View style={[styles.topBar, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        <View style={styles.brand}>
          <View style={[styles.brandMark, { backgroundColor: colors.primary }]}>
            <Text style={styles.brandLetter}>N</Text>
          </View>
          <Text style={[styles.brandName, { color: colors.text }]}>Shared note</Text>
        </View>
        <Pressable accessibilityRole="button" onPress={goToApp} style={styles.openAppButton}>
          <Text style={{ color: colors.primary, fontWeight: '600' }}>Open Noted</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.noteContent}>
        <View
          style={[
            styles.noteCard,
            {
              backgroundColor: note.color || colors.card,
              borderColor: colors.border,
            },
          ]}>
          <Text style={[styles.sharedTitle, { color: colors.text }]}>
            {unlockedNote.title || 'Untitled'}
          </Text>
          <Text style={[styles.updatedAt, { color: colors.muted }]}>
            Last updated: {formatUpdatedAt(note.updatedAt)}
          </Text>
          <Text selectable style={[styles.sharedContent, { color: colors.text }]}>
            {unlockedNote.content || 'No content'}
          </Text>

          {note.deleteOnView && (
            <View style={[styles.warning, { backgroundColor: colors.note }]}>
              <Text style={[styles.warningText, { color: colors.error }]}>
                This is a self-destruct note. It will be removed after its next view.
              </Text>
            </View>
          )}

          <Text style={[styles.owner, { color: colors.muted }]}>Shared by {note.owner.name}</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function PrimaryButton({
  label,
  onPress,
  colors,
  disabled = false,
  loading = false,
}: {
  label: string;
  onPress: () => void;
  colors: AppColors;
  disabled?: boolean;
  loading?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.primaryButton,
        { backgroundColor: colors.primary },
        disabled && styles.disabled,
      ]}>
      {loading ? (
        <ActivityIndicator color="#ffffff" />
      ) : (
        <Text style={styles.primaryButtonText}>{label}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    padding: 20,
  },
  centerContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  unlockCard: {
    width: '100%',
    maxWidth: 450,
    alignSelf: 'center',
    alignItems: 'stretch',
    borderWidth: 1,
    borderRadius: 18,
    padding: 24,
    gap: 14,
  },
  errorCard: {
    width: '100%',
    maxWidth: 440,
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 18,
    padding: 24,
    gap: 12,
  },
  lockIcon: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockGlyph: {
    fontSize: 26,
  },
  largeMark: {
    fontSize: 42,
    fontWeight: '700',
  },
  title: {
    fontSize: 25,
    lineHeight: 32,
    textAlign: 'center',
    fontWeight: '700',
  },
  description: {
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
  },
  hint: {
    fontSize: 12,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 13,
    fontSize: 16,
  },
  error: {
    fontSize: 13,
    lineHeight: 19,
  },
  primaryButton: {
    minHeight: 46,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primaryButtonText: {
    color: '#ffffff',
    fontWeight: '700',
  },
  disabled: {
    opacity: 0.55,
  },
  openAppButton: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  topBar: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  brandMark: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandLetter: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },
  brandName: {
    fontSize: 17,
    fontWeight: '700',
  },
  noteContent: {
    flexGrow: 1,
    alignItems: 'center',
    padding: 20,
  },
  noteCard: {
    width: '100%',
    maxWidth: 850,
    minHeight: 360,
    borderWidth: 1,
    borderRadius: 16,
    padding: 24,
    gap: 14,
  },
  sharedTitle: {
    fontSize: 28,
    lineHeight: 36,
    fontWeight: '700',
  },
  updatedAt: {
    fontSize: 12,
  },
  sharedContent: {
    minHeight: 220,
    fontSize: 16,
    lineHeight: 25,
  },
  warning: {
    padding: 12,
    borderRadius: 9,
  },
  warningText: {
    fontSize: 13,
    fontWeight: '600',
  },
  owner: {
    fontSize: 12,
  },
});
