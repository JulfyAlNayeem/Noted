import { useState } from 'react'
import { useAuthStore } from '@/stores/auth-store'
import { migrateGuestNotes } from '@/lib/guest-notes'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Lock, AlertTriangle, Eye, EyeOff } from 'lucide-react'

interface EncryptionKeyModalProps {
  isSetup?: boolean
}

export function EncryptionKeyModal({ isSetup = false }: EncryptionKeyModalProps) {
  const [encryptionKey, setEncryptionKey] = useState('')
  const [confirmEncryptionKey, setConfirmEncryptionKey] = useState('')
  const [showEncryptionKey, setShowEncryptionKey] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const { initializeEncryptionKey, logout } = useAuthStore()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setIsLoading(true)

    try {
      if (encryptionKey.length < 8) {
        throw new Error('Encryption key must be at least 8 characters')
      }
      if (isSetup && encryptionKey !== confirmEncryptionKey) {
        throw new Error('Encryption keys do not match')
      }
      await initializeEncryptionKey(encryptionKey)
      const initializedKey = useAuthStore.getState().encryptionKey
      if (initializedKey) {
        await migrateGuestNotes(initializedKey)
      }
      if (isSetup) {
        sessionStorage.removeItem('noted:new-encryption-key-user')
      }
    } catch (err) {
      console.error('Encryption key initialization error:', err)
      setError(err instanceof Error ? err.message : 'Failed to set encryption key')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Dialog open={true}>
      <DialogContent className="sm:max-w-md" onPointerDownOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Lock className="h-5 w-5" />
            {isSetup ? 'Set Your Encryption Key' : 'Enter Your Encryption Key'}
          </DialogTitle>
          <DialogDescription>
            {isSetup
              ? 'Create a private key for your new account. This key will be used to encrypt and decrypt your notes.'
              : 'Enter the encryption key you set for this account to unlock your notes.'}
          </DialogDescription>
        </DialogHeader>
        
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="encryption-key">Encryption Key</Label>
            <div className="relative">
              <Input
                id="encryption-key"
                type={showEncryptionKey ? 'text' : 'password'}
                placeholder="Enter your secret encryption key"
                value={encryptionKey}
                onChange={(e) => setEncryptionKey(e.target.value)}
                autoFocus
                className="pr-10"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute right-1 top-1/2 h-8 w-8 -translate-y-1/2"
                aria-label={showEncryptionKey ? 'Hide encryption key' : 'Show encryption key'}
                aria-pressed={showEncryptionKey}
                onClick={() => setShowEncryptionKey((visible) => !visible)}
              >
                {showEncryptionKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Minimum 8 characters. {isSetup
                ? 'Keep this key safe; it cannot be recovered.'
                : 'Use the same key you set for this account.'}
            </p>
          </div>

          {isSetup && (
            <div className="space-y-2">
              <Label htmlFor="confirm-encryption-key">Confirm Encryption Key</Label>
              <Input
                id="confirm-encryption-key"
                type={showEncryptionKey ? 'text' : 'password'}
                placeholder="Enter the encryption key again"
                value={confirmEncryptionKey}
                onChange={(e) => setConfirmEncryptionKey(e.target.value)}
                autoComplete="new-password"
              />
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 text-sm text-destructive">
              <AlertTriangle className="h-4 w-4" />
              {error}
            </div>
          )}

          <div className="bg-muted/50 rounded-lg p-3 text-sm space-y-2">
            <p className="font-medium flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-yellow-500" />
              Important
            </p>
            <ul className="list-disc list-inside space-y-1 text-muted-foreground">
              <li>Remember this key - it cannot be recovered</li>
              <li>Using a different key will show empty/garbled notes</li>
              <li>Your notes are encrypted with this key before being saved</li>
            </ul>
          </div>

          <div className="flex justify-between">
            <Button type="button" variant="ghost" onClick={logout}>
              Sign Out
            </Button>
            <Button type="submit" disabled={isLoading || encryptionKey.length < 8}>
              {isLoading
                ? (isSetup ? 'Setting key...' : 'Unlocking...')
                : (isSetup ? 'Set Encryption Key' : 'Unlock Notes')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
