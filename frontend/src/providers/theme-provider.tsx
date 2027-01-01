import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

export type ThemeName = 'light' | 'dark' | 'dark-ocean' | 'dark-forest' | 'dark-sunset' | 'dark-purple';

export interface AppColors {
  background: string;
  card: string;
  input: string;
  note: string;
  border: string;
  text: string;
  muted: string;
  primary: string;
  primaryLight: string;
  success: string;
  error: string;
}

export const themeOptions: { value: ThemeName; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'dark-ocean', label: 'Ocean Night' },
  { value: 'dark-forest', label: 'Forest Night' },
  { value: 'dark-sunset', label: 'Sunset' },
  { value: 'dark-purple', label: 'Purple Night' },
];

const themeColors: Record<ThemeName, AppColors> = {
  light: {
    background: '#f5f7fb',
    card: '#ffffff',
    input: '#ffffff',
    note: '#eef3fb',
    border: '#d8deea',
    text: '#172033',
    muted: '#667085',
    primary: '#315fbd',
    primaryLight: '#e3ecff',
    success: '#17834b',
    error: '#c03535',
  },
  dark: {
    background: '#111827',
    card: '#1b2535',
    input: '#111827',
    note: '#202e42',
    border: '#344258',
    text: '#f5f7fb',
    muted: '#aab4c5',
    primary: '#81a9ff',
    primaryLight: '#263b62',
    success: '#6bd39a',
    error: '#ff8b8b',
  },
  'dark-ocean': {
    background: '#071923',
    card: '#102d3a',
    input: '#0a202b',
    note: '#123643',
    border: '#28515e',
    text: '#e8f7fb',
    muted: '#9ab9c1',
    primary: '#55c6d9',
    primaryLight: '#153c4a',
    success: '#74d6a0',
    error: '#ff9898',
  },
  'dark-forest': {
    background: '#101b14',
    card: '#1c2b20',
    input: '#142119',
    note: '#243729',
    border: '#3a5140',
    text: '#eef6ef',
    muted: '#b0c1b2',
    primary: '#8ecb8e',
    primaryLight: '#29432c',
    success: '#8bd49c',
    error: '#ff9999',
  },
  'dark-sunset': {
    background: '#211714',
    card: '#35231e',
    input: '#281b17',
    note: '#412a20',
    border: '#604034',
    text: '#fff3ec',
    muted: '#d1b3a5',
    primary: '#ffad75',
    primaryLight: '#513122',
    success: '#a4d49b',
    error: '#ff9999',
  },
  'dark-purple': {
    background: '#191426',
    card: '#28203a',
    input: '#20192f',
    note: '#332746',
    border: '#4d3b65',
    text: '#f5efff',
    muted: '#c0b2d4',
    primary: '#c09aff',
    primaryLight: '#3e2f5c',
    success: '#8fdbb1',
    error: '#ff9999',
  },
};

const THEME_STORAGE_KEY = 'noted.theme';

interface ThemeContextValue {
  theme: ThemeName;
  colors: AppColors;
  setTheme: (theme: ThemeName) => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

async function getStoredTheme(): Promise<string | null> {
  if (Platform.OS === 'web') {
    return globalThis.localStorage.getItem(THEME_STORAGE_KEY);
  }
  const SecureStore = await import('expo-secure-store');
  return SecureStore.getItemAsync(THEME_STORAGE_KEY);
}

async function storeTheme(theme: ThemeName): Promise<void> {
  if (Platform.OS === 'web') {
    globalThis.localStorage.setItem(THEME_STORAGE_KEY, theme);
    return;
  }
  const SecureStore = await import('expo-secure-store');
  await SecureStore.setItemAsync(THEME_STORAGE_KEY, theme);
}

function isThemeName(value: string): value is ThemeName {
  return themeOptions.some((option) => option.value === value);
}

export function AppThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeValue] = useState<ThemeName>('dark');

  useEffect(() => {
    let active = true;
    getStoredTheme()
      .then((savedTheme) => {
        if (active && savedTheme && isThemeName(savedTheme)) {
          setThemeValue(savedTheme);
        }
      })
      .catch(() => {
        if (active) {
          console.error('Unable to restore the saved theme.');
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const setTheme = useCallback(async (nextTheme: ThemeName) => {
    await storeTheme(nextTheme);
    setThemeValue(nextTheme);
  }, []);

  const value = useMemo(
    () => ({ theme, colors: themeColors[theme], setTheme }),
    [setTheme, theme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useAppTheme must be used within an AppThemeProvider.');
  }
  return context;
}
