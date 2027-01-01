import * as Crypto from 'expo-crypto';
import { Link, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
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

import { authApi, getAuthErrorMessage } from '@/lib/api';
import { useAuth } from '@/providers/auth-provider';
import { useAppTheme } from '@/providers/theme-provider';

type AuthMode = 'login' | 'register';

const passwordRules = [
  { label: 'At least 8 characters', test: (password: string) => password.length >= 8 },
  { label: 'One uppercase letter', test: (password: string) => /[A-Z]/.test(password) },
  { label: 'One lowercase letter', test: (password: string) => /[a-z]/.test(password) },
  { label: 'One number', test: (password: string) => /[0-9]/.test(password) },
];

function bytesToBase64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes));
}

export function AuthScreen({ mode }: { mode: AuthMode }) {
  const isRegister = mode === 'register';
  const { authenticate, isLoading, storageError } = useAuth();
  const router = useRouter();
  const { colors } = useAppTheme();
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const requirements = useMemo(
    () => passwordRules.map((rule) => ({ ...rule, met: rule.test(password) })),
    [password],
  );
  const validPassword = requirements.every((requirement) => requirement.met);
  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;
  const validUsername = /^[a-zA-Z0-9_]{3,30}$/.test(name);
  const disabled =
    isSubmitting ||
    isLoading ||
    !name.trim() ||
    !password ||
    (isRegister && (!validUsername || !validPassword || !passwordsMatch));

  async function handleSubmit() {
    Keyboard.dismiss();
    setError(null);

    if (!name.trim() || !password) {
      setError('Enter your username and password.');
      return;
    }
    if (isRegister && !validUsername) {
      setError('Username must be 3–30 letters, numbers, or underscores.');
      return;
    }
    if (isRegister && !validPassword) {
      setError('Password does not meet the requirements.');
      return;
    }
    if (isRegister && !passwordsMatch) {
      setError('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      let session;
      if (isRegister) {
        const salt = await Crypto.getRandomBytesAsync(16);
        session = await authApi.register(name.trim(), password, bytesToBase64(salt));
      } else {
        session = await authApi.login(name.trim(), password);
      }

      await authenticate(session);
      router.replace('/');
    } catch (submitError: unknown) {
      setError(
        getAuthErrorMessage(
          submitError,
          isRegister ? 'Registration failed. Please try again.' : 'Sign in failed. Please try again.',
        ),
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  if (isLoading) {
    return (
      <SafeAreaView style={[styles.loading, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.primary} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled">
          <View style={[styles.content, { maxWidth: 460 }]}>
            <View style={styles.header}>
              <View style={[styles.logo, { backgroundColor: colors.primaryLight }]}>
                <Text style={[styles.logoText, { color: colors.primary }]}>N</Text>
              </View>
              <Text style={[styles.title, { color: colors.text }]}>
                {isRegister ? 'Create Account' : 'Welcome to Noted'}
              </Text>
              <Text style={[styles.subtitle, { color: colors.muted }]}>
                {isRegister ? 'Start taking secure notes' : 'Secure, encrypted note-taking'}
              </Text>
            </View>

            <View
              style={[
                styles.card,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}>
              <Text style={[styles.label, { color: colors.text }]}>Username</Text>
              <TextInput
                accessibilityLabel="Username"
                autoCapitalize="none"
                autoComplete="username"
                autoCorrect={false}
                maxLength={30}
                onChangeText={(value) => {
                  setName(value);
                  setError(null);
                }}
                placeholder={isRegister ? 'Choose a username' : 'Enter your username'}
                placeholderTextColor={colors.muted}
                returnKeyType="next"
                selectionColor={colors.primary}
                style={[
                  styles.input,
                  { backgroundColor: colors.input, borderColor: colors.border, color: colors.text },
                ]}
                value={name}
              />
              {isRegister && (
                <Text style={[styles.hint, { color: colors.muted }]}>
                  Letters, numbers, and underscores only
                </Text>
              )}

              <Text style={[styles.label, styles.passwordLabel, { color: colors.text }]}>
                Password
              </Text>
              <TextInput
                accessibilityLabel="Password"
                autoCapitalize="none"
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                maxLength={100}
                onChangeText={(value) => {
                  setPassword(value);
                  setError(null);
                }}
                onSubmitEditing={isRegister ? undefined : handleSubmit}
                placeholder={isRegister ? 'Create a password' : 'Enter your password'}
                placeholderTextColor={colors.muted}
                returnKeyType={isRegister ? 'next' : 'done'}
                secureTextEntry
                selectionColor={colors.primary}
                style={[
                  styles.input,
                  { backgroundColor: colors.input, borderColor: colors.border, color: colors.text },
                ]}
                value={password}
              />

              {isRegister && (
                <View style={styles.requirements}>
                  {requirements.map((requirement) => (
                    <Text
                      key={requirement.label}
                      style={[
                        styles.hint,
                        { color: requirement.met ? colors.success : colors.muted },
                      ]}>
                      {requirement.met ? '✓ ' : '○ '}
                      {requirement.label}
                    </Text>
                  ))}
                </View>
              )}

              {isRegister && (
                <>
                  <Text style={[styles.label, styles.passwordLabel, { color: colors.text }]}>
                    Confirm Password
                  </Text>
                  <TextInput
                    accessibilityLabel="Confirm password"
                    autoCapitalize="none"
                    autoComplete="new-password"
                    maxLength={100}
                    onChangeText={(value) => {
                      setConfirmPassword(value);
                      setError(null);
                    }}
                    onSubmitEditing={handleSubmit}
                    placeholder="Confirm your password"
                    placeholderTextColor={colors.muted}
                    returnKeyType="done"
                    secureTextEntry
                    selectionColor={colors.primary}
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.input,
                        borderColor: colors.border,
                        color: colors.text,
                      },
                    ]}
                    value={confirmPassword}
                  />
                  {confirmPassword.length > 0 && (
                    <Text
                      style={[
                        styles.hint,
                        { color: passwordsMatch ? colors.success : colors.error },
                      ]}>
                      {passwordsMatch ? '✓ Passwords match' : 'Passwords do not match'}
                    </Text>
                  )}
                </>
              )}

              {(error || storageError) && (
                <Text accessibilityRole="alert" style={[styles.error, { color: colors.error }]}>
                  {error ?? storageError}
                </Text>
              )}

              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: disabled }}
                disabled={disabled}
                onPress={handleSubmit}
                style={({ pressed }) => [
                  styles.submitButton,
                  { backgroundColor: colors.primary },
                  disabled && styles.disabledButton,
                  pressed && !disabled && styles.pressedButton,
                ]}>
                {isSubmitting ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <Text style={styles.submitText}>
                    {isRegister ? 'Create Account' : 'Sign In'}
                  </Text>
                )}
              </Pressable>
            </View>

            <View
              style={[
                styles.securityNote,
                { backgroundColor: colors.note, borderColor: colors.border },
              ]}>
              <Text style={[styles.securityTitle, { color: colors.text }]}>
                {isRegister ? 'Privacy First' : 'End-to-End Encrypted'}
              </Text>
              <Text style={[styles.securityDescription, { color: colors.muted }]}>
                {isRegister
                  ? 'We only need your username and password. No email or personal info required.'
                  : 'Your notes are encrypted with your personal key. Only you can read them.'}
              </Text>
            </View>

            <View style={styles.footer}>
              <Text style={[styles.footerText, { color: colors.muted }]}>
                {isRegister ? 'Already have an account? ' : "Don't have an account? "}
              </Text>
              <Link href={isRegister ? '/login' : '/register'} asChild>
                <Pressable accessibilityRole="link">
                  <Text style={[styles.link, { color: colors.primary }]}>
                    {isRegister ? 'Sign in' : 'Create one'}
                  </Text>
                </Pressable>
              </Link>
            </View>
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
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 32,
  },
  content: {
    width: '100%',
    alignSelf: 'center',
    gap: 20,
  },
  header: {
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  logo: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  logoText: {
    fontSize: 32,
    fontWeight: '700',
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 15,
    textAlign: 'center',
  },
  card: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 22,
    gap: 10,
    shadowColor: '#14213d',
    shadowOpacity: 0.08,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
  },
  passwordLabel: {
    marginTop: 8,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 13,
    fontSize: 16,
  },
  hint: {
    fontSize: 12,
    lineHeight: 18,
  },
  requirements: {
    gap: 3,
    paddingVertical: 2,
  },
  error: {
    fontSize: 13,
    lineHeight: 19,
  },
  submitButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
    marginTop: 6,
  },
  submitText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
  disabledButton: {
    opacity: 0.55,
  },
  pressedButton: {
    opacity: 0.8,
  },
  securityNote: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    gap: 5,
  },
  securityTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  securityDescription: {
    fontSize: 13,
    lineHeight: 19,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    flexWrap: 'wrap',
    paddingBottom: 8,
  },
  footerText: {
    fontSize: 14,
  },
  link: {
    fontSize: 14,
    fontWeight: '600',
  },
});
