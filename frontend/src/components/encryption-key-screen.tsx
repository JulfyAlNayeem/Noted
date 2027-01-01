import { useState } from 'react';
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
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/providers/auth-provider';
import { useAppTheme } from '@/providers/theme-provider';

export function EncryptionKeyScreen() {
  const { initializeEncryptionKey, isLoading, logout, storageError, user } = useAuth();
  const { colors } = useAppTheme();
  const router = useRouter();
  const [passphrase, setPassphrase] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleUnlock() {
    Keyboard.dismiss();
    setError(null);
    if (passphrase.length < 8) {
      setError('Your encryption key must be at least 8 characters.');
      return;
    }

    setSubmitting(true);
    try {
      await initializeEncryptionKey(passphrase);
    } catch (unlockError) {
      setError(
        unlockError instanceof Error
          ? unlockError.message
          : 'Unable to unlock your notes. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    try {
      await logout();
      router.replace('/login');
    } catch {
      setError('Unable to sign out while account data is being saved.');
    }
  }

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}>
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={[styles.icon, { backgroundColor: colors.primaryLight }]}>
              <Text style={[styles.lock, { color: colors.primary }]}>◆</Text>
            </View>
            <Text style={[styles.title, { color: colors.text }]}>Unlock your notes</Text>
            <Text style={[styles.description, { color: colors.muted }]}>
              Enter your encryption key to decrypt notes for {user?.name}. It stays on this device
              and is never sent to the server.
            </Text>

            <TextInput
              accessibilityLabel="Encryption key"
              autoCapitalize="none"
              autoComplete="off"
              onChangeText={(value) => {
                setPassphrase(value);
                setError(null);
              }}
              onSubmitEditing={handleUnlock}
              placeholder="Enter your encryption key"
              placeholderTextColor={colors.muted}
              returnKeyType="done"
              secureTextEntry
              selectionColor={colors.primary}
              style={[
                styles.input,
                { backgroundColor: colors.input, borderColor: colors.border, color: colors.text },
              ]}
              value={passphrase}
            />
            <Text style={[styles.hint, { color: colors.muted }]}>
              Use the same key on every device. It cannot be recovered if you forget it.
            </Text>

            {(error || storageError) && (
              <Text accessibilityRole="alert" style={[styles.error, { color: colors.error }]}>
                {error ?? storageError}
              </Text>
            )}

            <Pressable
              accessibilityRole="button"
              disabled={isLoading || submitting || passphrase.length < 8}
              onPress={handleUnlock}
              style={({ pressed }) => [
                styles.primaryButton,
                { backgroundColor: colors.primary },
                (isLoading || submitting || passphrase.length < 8) && styles.disabled,
                pressed && styles.pressed,
              ]}>
              {submitting ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <Text style={styles.buttonText}>Unlock Notes</Text>
              )}
            </Pressable>

            <Pressable accessibilityRole="button" onPress={handleLogout} style={styles.signOut}>
              <Text style={[styles.signOutText, { color: colors.muted }]}>Sign out</Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    alignItems: 'stretch',
    borderWidth: 1,
    borderRadius: 18,
    padding: 24,
    gap: 14,
  },
  icon: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lock: {
    fontSize: 26,
  },
  title: {
    fontSize: 26,
    fontWeight: '700',
    textAlign: 'center',
  },
  description: {
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    marginBottom: 8,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    fontSize: 16,
  },
  hint: {
    fontSize: 12,
    lineHeight: 18,
  },
  error: {
    fontSize: 13,
    lineHeight: 19,
  },
  primaryButton: {
    minHeight: 48,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  buttonText: {
    color: '#ffffff',
    fontWeight: '700',
  },
  disabled: {
    opacity: 0.55,
  },
  pressed: {
    opacity: 0.82,
  },
  signOut: {
    alignItems: 'center',
    padding: 8,
  },
  signOutText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
