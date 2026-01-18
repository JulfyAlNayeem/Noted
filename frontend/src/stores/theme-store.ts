import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type Theme = 'light' | 'dark' | 'dark-ocean' | 'dark-forest' | 'dark-sunset' | 'dark-purple'

interface ThemeState {
  theme: Theme
  setTheme: (theme: Theme) => void
}

export const THEMES: { value: Theme; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'dark-ocean', label: 'Ocean Night' },
  { value: 'dark-forest', label: 'Forest Night' },
  { value: 'dark-sunset', label: 'Sunset' },
  { value: 'dark-purple', label: 'Purple Night' },
]

export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({
      theme: 'dark',
      setTheme: (theme) => set({ theme }),
    }),
    {
      name: 'theme-storage',
    }
  )
)
