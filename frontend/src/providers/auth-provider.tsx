import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Platform } from 'react-native';
import type { AESEncryptionKey } from 'expo-crypto';

import { setApiToken, type AuthSession, type AuthUser } from '@/lib/api';
import { base64ToBytes, deriveKey } from '@/lib/encryption';

const AUTH_STORAGE_KEY = 'noted.auth-session';
const ENCRYPTION_KEY_STORAGE_KEY = 'noted.encryption-key';

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  encryptionKey: AESEncryptionKey | null;
  isLoading: boolean;
  storageError: string | null;
  authenticate: (session: AuthSession) => Promise<void>;
  initializeEncryptionKey: (passphrase: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function isAuthSession(value: unknown): value is AuthSession {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const record = value as Record<string, unknown>;
  const user = record.user;
  if (typeof user !== 'object' || user === null) {
    return false;
  }

  const userRecord = user as Record<string, unknown>;
  return (
    typeof record.token === 'string' &&
    typeof userRecord.id === 'string' &&
    typeof userRecord.name === 'string' &&
    typeof userRecord.createdAt === 'string'
  );
}

async function getStoredValue(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    return globalThis.localStorage.getItem(key);
  }

  const SecureStore = await import('expo-secure-store');
  return SecureStore.getItemAsync(key);
}

async function setStoredValue(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    globalThis.localStorage.setItem(key, value);
    return;
  }

  const SecureStore = await import('expo-secure-store');
  await SecureStore.setItemAsync(key, value);
}

async function removeStoredValue(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    globalThis.localStorage.removeItem(key);
    return;
  }

  const SecureStore = await import('expo-secure-store');
  await SecureStore.deleteItemAsync(key);
}

function getLegacyWebValue(key: string): string | null {
  return Platform.OS === 'web' ? globalThis.localStorage.getItem(key) : null;
}

function removeLegacyWebKeys() {
  if (Platform.OS === 'web') {
    globalThis.localStorage.removeItem('keySalt');
    globalThis.localStorage.removeItem('encryptionKey');
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [encryptionKey, setEncryptionKey] = useState<AESEncryptionKey | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [storageError, setStorageError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function restoreSession() {
      try {
        const storedValue = await getStoredValue(AUTH_STORAGE_KEY);
        if (!storedValue) {
          return;
        }

        const session: unknown = JSON.parse(storedValue);
        if (!isAuthSession(session)) {
          throw new Error('Stored sign-in data is invalid.');
        }

        const storedKey =
          (await getStoredValue(ENCRYPTION_KEY_STORAGE_KEY)) ??
          getLegacyWebValue('encryptionKey');

        if (!active) {
          return;
        }

        setUser(session.user);
        setToken(session.token);
        setApiToken(session.token);

        if (storedKey) {
          const restoredKey = await import('expo-crypto').then(({ AESEncryptionKey: Key }) =>
            Key.import(storedKey, 'base64'),
          );
          if (active) {
            setEncryptionKey(restoredKey);
          }
        }
      } catch {
        if (active) {
          setStorageError('Could not restore saved account data. Sign in again or unlock your notes.');
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void restoreSession();
    return () => {
      active = false;
    };
  }, []);

  const authenticate = useCallback(async (session: AuthSession) => {
    await setStoredValue(AUTH_STORAGE_KEY, JSON.stringify(session));
    setApiToken(session.token);
    setUser(session.user);
    setToken(session.token);
    setStorageError(null);
  }, []);

  const initializeEncryptionKey = useCallback(
    async (passphrase: string) => {
      if (!user) {
        throw new Error('Sign in before unlocking your notes.');
      }

      if (user.encryptionKeySalt) {
        const salt = base64ToBytes(user.encryptionKeySalt);
        if (salt.length !== 16) {
          throw new Error('The account encryption salt is invalid.');
        }

        const { key } = await deriveKey(passphrase, salt);
        await setStoredValue(ENCRYPTION_KEY_STORAGE_KEY, await key.encoded('base64'));
        setEncryptionKey(key);
        setStorageError(null);
        return;
      }

      const legacySalt = getLegacyWebValue('keySalt');
      const legacyKey = getLegacyWebValue('encryptionKey');
      if (legacySalt && legacyKey) {
        const salt = base64ToBytes(legacySalt);
        const { key } = await deriveKey(passphrase, salt);
        if ((await key.encoded('base64')) !== legacyKey) {
          throw new Error('Incorrect encryption key.');
        }

        await setStoredValue(ENCRYPTION_KEY_STORAGE_KEY, await key.encoded('base64'));
        setEncryptionKey(key);
        removeLegacyWebKeys();
        setStorageError(null);
        return;
      }

      throw new Error('No encryption salt found for this account.');
    },
    [user],
  );

  const logout = useCallback(async () => {
    await Promise.all([
      removeStoredValue(AUTH_STORAGE_KEY),
      removeStoredValue(ENCRYPTION_KEY_STORAGE_KEY),
    ]);
    removeLegacyWebKeys();
    setApiToken(null);
    setUser(null);
    setToken(null);
    setEncryptionKey(null);
    setStorageError(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      encryptionKey,
      isLoading,
      storageError,
      authenticate,
      initializeEncryptionKey,
      logout,
    }),
    [
      authenticate,
      encryptionKey,
      initializeEncryptionKey,
      isLoading,
      logout,
      storageError,
      token,
      user,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider.');
  }
  return context;
}
