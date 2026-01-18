import { useState } from 'react'
import { useAuthStore } from '@/stores/auth-store'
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
import { Lock, AlertTriangle } from 'lucide-react'

export function EncryptionKeyModal() {
  const [encryptionKey, setEncryptionKey] = useState('')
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
      await initializeEncryptionKey(encryptionKey)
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
            Enter Your Encryption Key
          </DialogTitle>
          <DialogDescription>
            Your encryption key is used to encrypt and decrypt your notes. 
            This key never leaves your device and is not stored on our servers.
          </DialogDescription>
        </DialogHeader>
        
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="encryption-key">Encryption Key</Label>
            <Input
              id="encryption-key"
              type="password"
              placeholder="Enter your secret encryption key"
              value={encryptionKey}
              onChange={(e) => setEncryptionKey(e.target.value)}
              autoFocus
            />
            <p className="text-xs text-muted-foreground">
              Minimum 8 characters. Use the same key across sessions to access your notes.
            </p>
          </div>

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
              {isLoading ? 'Unlocking...' : 'Unlock Notes'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
