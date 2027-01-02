import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useAuthStore } from '@/stores/auth-store'
import { useThemeStore } from '@/stores/theme-store'
import { Toaster } from '@/components/ui/toaster'
import { LoginPage } from '@/pages/LoginPage'
import { RegisterPage } from '@/pages/RegisterPage'
import { NotesPage } from '@/pages/NotesPage'
import { SharedNotePage } from '@/pages/SharedNotePage'
import { EncryptionKeyModal } from '@/components/EncryptionKeyModal'
import { useEffect, useState } from 'react'

function PrivateRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isGuest, encryptionKey, user } = useAuthStore()
  const [isRestoringKey, setIsRestoringKey] = useState(true)
  const isNewEncryptionKeySetup =
    sessionStorage.getItem('noted:new-encryption-key-user') === user?.id
  
  // Try to restore encryption key from localStorage on mount
  useEffect(() => {
    async function restoreKey() {
      const keyBase64 = localStorage.getItem('encryptionKey')
      const saltBase64 = localStorage.getItem('keySalt')
      
      if (keyBase64 && saltBase64 && !encryptionKey) {
        try {
          const keyBinary = atob(keyBase64)
          const keyData = new Uint8Array(keyBinary.length)
          for (let i = 0; i < keyBinary.length; i++) {
            keyData[i] = keyBinary.charCodeAt(i)
          }
          
          const saltBinary = atob(saltBase64)
          const salt = new Uint8Array(saltBinary.length)
          for (let i = 0; i < saltBinary.length; i++) {
            salt[i] = saltBinary.charCodeAt(i)
          }
          
          const key = await crypto.subtle.importKey(
            'raw',
            keyData,
            { name: 'AES-GCM' },
            true,
            ['encrypt', 'decrypt']
          )
          
          useAuthStore.setState({ encryptionKey: key, keySalt: salt })
        } catch (error) {
          console.error('Failed to restore encryption key:', error)
        }
      }
      setIsRestoringKey(false)
    }
    
    restoreKey()
  }, [encryptionKey])
  
  if (!isAuthenticated && !isGuest) {
    return <Navigate to="/login" replace />
  }

  if (isGuest) {
    return <>{children}</>
  }
  
  if (isRestoringKey) {
    return <div className="min-h-screen flex items-center justify-center text-xs">Allah! The One who keeps everything concealed through mercy and forgiveness...</div>
  }
  
  if (!encryptionKey) {
    return <EncryptionKeyModal isSetup={isNewEncryptionKeySetup} />
  }
  
  return <>{children}</>
}

function App() {
  const { theme } = useThemeStore()
  
  useEffect(() => {
    // Remove all theme classes
    document.documentElement.classList.remove(
      'dark', 'dark-ocean', 'dark-forest', 'dark-sunset', 'dark-purple'
    )
    // Add current theme class
    if (theme !== 'light') {
      document.documentElement.classList.add(theme)
    }
  }, [theme])

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/shared/:shareId" element={<SharedNotePage />} />
        <Route
          path="/"
          element={
            <PrivateRoute>
              <NotesPage />
            </PrivateRoute>
          }
        />
        <Route
          path="/archived"
          element={
            <PrivateRoute>
              <NotesPage archived />
            </PrivateRoute>
          }
        />
        <Route path="/trash" element={<PrivateRoute><NotesPage deleted /></PrivateRoute>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toaster />
    </BrowserRouter>
  )
}

export default App
