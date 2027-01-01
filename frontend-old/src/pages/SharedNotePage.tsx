import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import { shareApi } from '@/lib/api'
import { decrypt, verifyDecryption, importShareKey } from '@/lib/encryption'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { StickyNote, Lock, AlertTriangle, ArrowLeft } from 'lucide-react'
import { format } from 'date-fns'
import { toast } from '@/components/ui/use-toast'

interface SharedNote {
  id: string
  encryptedContent: string
  encryptedTitle: string
  iv: string
  ivTitle?: string
  ivContent?: string
  color: string
  updatedAt: string
  deleteOnView: boolean
  owner: {
    name: string
  }
}

export function SharedNotePage() {
  const { shareId } = useParams<{ shareId: string }>()
  const [shareKey, setShareKey] = useState('')
  const [note, setNote] = useState<SharedNote | null>(null)
  const [decryptedTitle, setDecryptedTitle] = useState('')
  const [decryptedContent, setDecryptedContent] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [isUnlocked, setIsUnlocked] = useState(false)

  // Fetch shared note metadata
  useEffect(() => {
    async function fetchNote() {
      if (!shareId) return
      
      try {
        const data = await shareApi.getSharedNote(shareId)
        setNote(data)
      } catch (err: any) {
        setError(err.response?.data?.message || 'Note not found or access denied')
      }
    }
    fetchNote()
  }, [shareId])

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!note || !shareKey) return
    
    setIsLoading(true)
    setError('')

    try {
      // Import the share key (it's a base64-encoded raw key)
      const key = await importShareKey(shareKey)
      
      // Use per-field IVs if present
      const contentIv = note.ivContent ?? note.iv
      const titleIv = note.ivTitle ?? note.iv

      // Try to decrypt to verify the key is correct
      const isValid = await verifyDecryption(note.encryptedContent, contentIv, key)
      
      if (!isValid) {
        throw new Error('Invalid encryption key')
      }

      // Decrypt the note
      const title = await decrypt(note.encryptedTitle, titleIv, key)
      const content = await decrypt(note.encryptedContent, contentIv, key)
      
      setDecryptedTitle(title)
      setDecryptedContent(content)
      setIsUnlocked(true)
      
      // Warn if note will be deleted
      if (note.deleteOnView) {
        toast({
          title: 'Self-Destruct Note',
          description: 'This note has been deleted after viewing.',
          variant: 'default',
        })
      }
    } catch (err) {
      console.error('Decryption error:', err)
      setError('Invalid encryption key. Please check and try again.')
    } finally {
      setIsLoading(false)
    }
  }

  if (error && !note) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <div className="text-center space-y-4">
          <AlertTriangle className="h-16 w-16 text-destructive mx-auto" />
          <h1 className="text-2xl font-bold">Note Not Found</h1>
          <p className="text-muted-foreground">{error}</p>
          <Link to="/">
            <Button variant="outline" className="gap-2">
              <ArrowLeft className="h-4 w-4" />
              Go to Notes
            </Button>
          </Link>
        </div>
      </div>
    )
  }

  if (!isUnlocked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <div className="w-full max-w-md space-y-8">
          {/* Header */}
          <div className="text-center">
            <div className="flex justify-center mb-4">
              <div className="rounded-full bg-primary/10 p-4">
                <Lock className="h-10 w-10 text-primary" />
              </div>
            </div>
            <h1 className="text-2xl font-bold">Encrypted Note</h1>
            <p className="text-muted-foreground mt-2">
              Enter the encryption key to view this note
            </p>
          </div>

          {/* Unlock Form */}
          <div className="bg-card rounded-lg border p-6 shadow-sm">
            <form onSubmit={handleUnlock} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="shareKey">Encryption Key</Label>
                <Input
                  id="shareKey"
                  type="password"
                  placeholder="Enter the shared encryption key"
                  value={shareKey}
                  onChange={(e) => setShareKey(e.target.value)}
                  required
                  autoFocus
                />
              </div>

              {error && (
                <div className="flex items-center gap-2 text-sm text-destructive">
                  <AlertTriangle className="h-4 w-4" />
                  {error}
                </div>
              )}

              <Button type="submit" className="w-full" disabled={isLoading || !shareKey}>
                {isLoading ? 'Decrypting...' : 'Unlock Note'}
              </Button>
            </form>
          </div>

          <p className="text-center text-sm text-muted-foreground">
            The person who shared this note should have provided you with the encryption key.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Simple header for shared view */}
      <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur">
        <div className="container flex h-14 items-center justify-between">
          <div className="flex items-center gap-2">
            <StickyNote className="h-6 w-6 text-primary" />
            <span className="text-lg font-semibold">Shared Note</span>
          </div>
          <Link to="/">
            <Button variant="outline" size="sm">
              Open Noted
            </Button>
          </Link>
        </div>
      </header>

      {/* Note content */}
      <main className="container py-6 max-w-3xl">
        <div className="bg-card rounded-lg border p-6 shadow-sm space-y-4">
          <div>
            <h1 className="text-2xl font-bold">{decryptedTitle || 'Untitled'}</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Last updated: {note && format(new Date(note.updatedAt), 'MMM d, yyyy h:mm a')}
            </p>
          </div>

          <div className="prose prose-sm dark:prose-invert max-w-none">
            <Textarea
              value={decryptedContent}
              readOnly
              className="min-h-[400px] border-none bg-transparent focus-visible:ring-0 resize-none"
              placeholder="No content"
            />
          </div>

          {note?.deleteOnView && (
            <div className="flex items-center gap-2 text-sm text-destructive bg-destructive/10 p-3 rounded-lg">
              <AlertTriangle className="h-4 w-4" />
              This was a self-destruct note and has been deleted.
            </div>
          )}

          <p className="text-xs text-muted-foreground flex items-center gap-1">
            <Lock className="h-3 w-3" />
            Shared by {note?.owner.name}
          </p>
        </div>
      </main>
    </div>
  )
}
