import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuthStore } from '@/stores/auth-store'
import { authApi } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NotebookText, AlertTriangle, Lock, Eye, EyeOff } from 'lucide-react'
import { toast } from '@/components/ui/use-toast'

export function LoginPage() {
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  
  const navigate = useNavigate()
  const { setAuth, enterGuestMode } = useAuthStore()

  const handleContinueAsGuest = () => {
    enterGuestMode()
    navigate('/')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setIsLoading(true)

    try {
      const { user, token } = await authApi.login(name, password)
      setAuth(user, token)
      toast({ title: 'Welcome back!', description: `Logged in as ${user.name}` })
      navigate('/')
    } catch (err: any) {
      setError(err.response?.data?.message || 'Invalid credentials')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <div className="w-full max-w-md space-y-8">
        {/* Header */}
        <div className="text-center">
          <div className="flex justify-center mb-4">
            <div className="rounded-full bg-primary/10 p-4">
              <NotebookText className="h-10 w-10 text-primary" />
            </div>
          </div>
          <h1 className="text-3xl font-bold">Welcome to Noted</h1>
          <p className="text-muted-foreground mt-2">
            Secure, encrypted note-taking
          </p>
        </div>

        {/* Login Form */}
        <div className="bg-card rounded-lg border p-6 shadow-sm">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Username</Label>
              <Input
                id="name"
                type="text"
                placeholder="Enter your username"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                autoFocus
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="pr-10"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-1 top-1/2 h-8 w-8 -translate-y-1/2"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((visible) => !visible)}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 text-sm text-destructive">
                <AlertTriangle className="h-4 w-4" />
                {error}
              </div>
            )}

            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading ? 'Signing in...' : 'Sign In'}
            </Button>
          </form>

          <div className="my-4 flex items-center gap-3" aria-hidden="true">
            <div className="h-px flex-1 bg-border" />
            <span className="text-xs text-muted-foreground">or</span>
            <div className="h-px flex-1 bg-border" />
          </div>

          <Button type="button" variant="outline" className="w-full" onClick={handleContinueAsGuest}>
            Continue in Guest Mode
          </Button>
        </div>

        {/* Security Note */}
        <div className="bg-muted/50 rounded-lg p-4 text-sm">
          <div className="flex items-start gap-3">
            <Lock className="h-5 w-5 text-primary mt-0.5" />
            <div>
              <p className="font-medium">End-to-End Encrypted</p>
              <p className="text-muted-foreground mt-1">
                Your notes are encrypted with your personal key. Only you can read them.
              </p>
            </div>
          </div>
        </div>

        {/* Register Link */}
        <p className="text-center text-sm text-muted-foreground">
          Don't have an account?{' '}
          <Link to="/register" className="text-primary hover:underline">
            Create one
          </Link>
        </p>
      </div>
    </div>
  )
}

// " AES‑GCM requires a unique IV for each encryption under the same key. The code reuses the single IV for both title and content of a note — this is a risky design choice and can weaken security. Prefer generating a fresh IV per encrypted message or use an authenticated wrapping scheme." but my question is then how will decrypt same note again and again?

// "AES‑GCM requires a unique IV per encryption under the same key. Reusing an IV leaks information and breaks integrity/authentication.
// A randomly-generated 12‑byte IV is fine if you persist it alongside the ciphertext (per-field or prefixed). When you later want to decrypt, you read that stored IV and call decrypt(key, ciphertext, iv) — same key, stored IV → correct plaintext." implement this but first you need to read my full process
