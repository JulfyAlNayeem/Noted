import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { deriveKey } from '@/lib/encryption'

interface User {
  id: string
  name: string
  createdAt: string
  encryptionKeySalt?: string
}

interface AuthState {
  user: User | null
  token: string | null
  encryptionKey: CryptoKey | null
  keySalt: Uint8Array | null
  isAuthenticated: boolean
  isGuest: boolean
  
  // Actions
  setAuth: (user: User, token: string) => void
  enterGuestMode: () => void
  setEncryptionKey: (key: CryptoKey, salt: Uint8Array) => void
  logout: () => void
  initializeEncryptionKey: (password: string) => Promise<void>
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      encryptionKey: null,
      keySalt: null,
      isAuthenticated: false,
      isGuest: false,
      
      setAuth: (user, token) => {
        localStorage.setItem('token', token)
        set({ user, token, isAuthenticated: true, isGuest: false })
      },

      enterGuestMode: () => {
        localStorage.removeItem('token')
        localStorage.removeItem('keySalt')
        localStorage.removeItem('encryptionKey')
        set({
          user: null,
          token: null,
          encryptionKey: null,
          keySalt: null,
          isAuthenticated: false,
          isGuest: true,
        })
      },
      
      setEncryptionKey: (encryptionKey, keySalt) => {
        // Store salt and key material as base64 for persistence in localStorage
        const saltBase64 = btoa(String.fromCharCode(...keySalt))
        localStorage.setItem('keySalt', saltBase64)
        
        // Export and store the key
        crypto.subtle.exportKey('raw', encryptionKey).then((keyData) => {
          const keyBase64 = btoa(String.fromCharCode(...new Uint8Array(keyData)))
          localStorage.setItem('encryptionKey', keyBase64)
        })
        
        set({ encryptionKey, keySalt })
      },
      
      logout: () => {
        localStorage.removeItem('token')
        localStorage.removeItem('keySalt')
        localStorage.removeItem('encryptionKey')
        set({
          user: null,
          token: null,
          encryptionKey: null,
          keySalt: null,
          isAuthenticated: false,
          isGuest: false,
        })
      },
      
      initializeEncryptionKey: async (password) => {
        const user = get().user
        
        // If user has a stored salt on the server, use it
        if (user?.encryptionKeySalt) {
          const saltBinary = atob(user.encryptionKeySalt)
          const salt = new Uint8Array(saltBinary.length)
          for (let i = 0; i < saltBinary.length; i++) {
            salt[i] = saltBinary.charCodeAt(i)
          }
          
          // Derive key from password using the server-stored salt
          const { key } = await deriveKey(password, salt)
          get().setEncryptionKey(key, salt)
          return
        }
        
        // Fallback: check for existing salt and key in localStorage (backward compatibility)
        const saltBase64 = localStorage.getItem('keySalt')
        const keyBase64 = localStorage.getItem('encryptionKey')
        
        // If we have a stored key, try to restore it
        // But we still need to verify the password matches by re-deriving
        if (saltBase64 && keyBase64) {
          try {
            const saltBinary = atob(saltBase64)
            const salt = new Uint8Array(saltBinary.length)
            for (let i = 0; i < saltBinary.length; i++) {
              salt[i] = saltBinary.charCodeAt(i)
            }
            
            // Re-derive the key from the password and salt to verify it matches
            const { key: derivedKey } = await deriveKey(password, salt)
            
            // Export both keys to compare them
            const derivedKeyData = await crypto.subtle.exportKey('raw', derivedKey)
            const keyBinary = atob(keyBase64)
            const storedKeyData = new Uint8Array(keyBinary.length)
            for (let i = 0; i < keyBinary.length; i++) {
              storedKeyData[i] = keyBinary.charCodeAt(i)
            }
            
            // Compare the keys
            const derivedArray = new Uint8Array(derivedKeyData)
            let keysMatch = derivedArray.length === storedKeyData.length
            if (keysMatch) {
              for (let i = 0; i < derivedArray.length; i++) {
                if (derivedArray[i] !== storedKeyData[i]) {
                  keysMatch = false
                  break
                }
              }
            }
            
            if (keysMatch) {
              // Keys match - use the derived key
              set({ encryptionKey: derivedKey, keySalt: salt })
              return
            } else {
              // Password doesn't match stored key
              throw new Error('Incorrect encryption key')
            }
          } catch (error) {
            // If restoration fails, clear stored data and derive fresh
            localStorage.removeItem('keySalt')
            localStorage.removeItem('encryptionKey')
            throw error
          }
        }
        
        // No stored key or verification failed - this shouldn't happen for new users
        // as they should have salt from server
        throw new Error('No encryption salt found. Please contact support.')
      },
    }),
    {
      name: 'auth-storage',
      partialize: (state) => ({
        user: state.user,
        token: state.token,
        isAuthenticated: state.isAuthenticated,
        isGuest: state.isGuest,
      }),
    }
  )
)
