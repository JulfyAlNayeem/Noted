import { useState, useEffect, useRef, useCallback } from 'react'
import { useAuthStore } from '@/stores/auth-store'
import { useNotesStore, type Note } from '@/stores/notes-store'
import { useThemeStore } from '@/stores/theme-store'
import { shareApi } from '@/lib/api'
import {
  createNoteOfflineFirst,
  deleteNoteOfflineFirst,
  hasPendingMutation,
  updateNoteOfflineFirst,
} from '@/lib/offline-notes'
import {
  createGuestNote,
  deleteGuestNote,
  updateGuestNote,
} from '@/lib/guest-notes'
import { encrypt, decrypt, generateShareKey, hashKey, importShareKey } from '@/lib/encryption'
import { cn, NOTE_COLORS } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import {
  Pin,
  PinOff,
  Archive,
  ArchiveRestore,
  Trash2,
  Palette,
  Clock,
  Share2,
  Copy,
  Check,
} from 'lucide-react'
import { format } from 'date-fns'
import { emitNoteUpdate, joinNote, leaveNote } from '@/lib/socket'
import { toast } from '@/components/ui/use-toast'

interface NoteEditorProps {
  note: Note | null
  isNew?: boolean
  onClose: () => void
  onSave: () => void
}

export function NoteEditor({ note, isNew, onClose, onSave }: NoteEditorProps) {
  const { encryptionKey, user, isGuest } = useAuthStore()
  const { theme } = useThemeStore()
  const { updateNote, addNote, removeNote } = useNotesStore()
  
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [isReady, setIsReady] = useState(Boolean(isNew))
  const [color, setColor] = useState(note?.color || '#ffffff')
  const [scheduledDelete, setScheduledDelete] = useState<string | null>(note?.scheduledDelete || null)
  const [isSaving, setIsSaving] = useState(false)
  const [showShareDialog, setShowShareDialog] = useState(false)
  const [shareKey, setShareKey] = useState('')
  const [shareLink, setShareLink] = useState('')
  const [copiedKey, setCopiedKey] = useState(false)
  const [copiedLink, setCopiedLink] = useState(false)
  const [deleteOnView, setDeleteOnView] = useState(false)
  
  const saveTimeoutRef = useRef<NodeJS.Timeout>()
  const decryptedFingerprintRef = useRef<string | null>(null)
  const noteFingerprint = note
    ? isGuest
      ? [note.title ?? '', note.content ?? '', note.updatedAt].join(':')
      : [
          note.encryptedTitle,
          note.encryptedContent,
          note.ivTitle ?? note.iv,
          note.ivContent ?? note.iv,
        ].join(':')
    : null
  const isDarkMode = theme !== 'light'
  const noteColor = NOTE_COLORS.find(c => c.value === color)
  const displayColor = isDarkMode ? (noteColor?.darkValue || NOTE_COLORS[0].darkValue) : (noteColor?.value || NOTE_COLORS[0].value)

  // Decrypt note content on load
  useEffect(() => {
    async function decryptNote() {
      if (isGuest && note) {
        setTitle(note.title ?? '')
        setContent(note.content ?? '')
        setColor(note.color)
        setScheduledDelete(note.scheduledDelete)
        decryptedFingerprintRef.current = noteFingerprint
        setIsReady(true)
        return
      }
      if (!note || !encryptionKey) return
      if (decryptedFingerprintRef.current === noteFingerprint) return
      setIsReady(false)
      try {
        // Prefer per-field IVs, fallback to legacy single iv
        const titleIv = (note as any).ivTitle ?? note.iv
        const contentIv = (note as any).ivContent ?? note.iv

        const decryptedTitle = await decrypt(note.encryptedTitle, titleIv, encryptionKey)
        const decryptedContent = await decrypt(note.encryptedContent, contentIv, encryptionKey)
        setTitle(decryptedTitle)
        setContent(decryptedContent)
        setColor(note.color)
        setScheduledDelete(note.scheduledDelete)
        decryptedFingerprintRef.current = noteFingerprint
        setIsReady(true)

        // Migration: if legacy single iv was used, re-encrypt with separate IVs and persist
        if (!((note as any).ivTitle) || !((note as any).ivContent)) {
          try {
            // Re-encrypt and save using separate IVs
            const { ciphertext: newEncryptedTitle, iv: newIvTitle } = await encrypt(decryptedTitle, encryptionKey)
            const { ciphertext: newEncryptedContent, iv: newIvContent } = await encrypt(decryptedContent, encryptionKey)

            await updateNoteOfflineFirst(user!.id, note.id, {
              encryptedContent: newEncryptedContent,
              encryptedTitle: newEncryptedTitle,
              ivTitle: newIvTitle,
              ivContent: newIvContent,
            })

            // Update local store to reflect new IVs
            updateNote(note.id, { encryptedContent: newEncryptedContent, encryptedTitle: newEncryptedTitle, ivTitle: newIvTitle, ivContent: newIvContent })
          } catch (e) {
            // Migration errors are non-fatal; just log
            console.error('Migration re-encrypt failed:', e)
          }
        }
      } catch (err) {
        toast({
          title: 'Decryption Error',
          description: 'Could not decrypt this note. It may have been encrypted with a different key.',
          variant: 'destructive',
        })
      }
    }
    
    if (!isNew) {
      decryptNote()
    }
  }, [note, noteFingerprint, encryptionKey, isNew, user, isGuest])

  // Join note room for real-time updates
  useEffect(() => {
    if (note?.id) {
      joinNote(note.id)
      return () => leaveNote(note.id)
    }
  }, [note?.id])

  // Auto-save with debounce
  const autoSave = useCallback(async () => {
    if (isGuest && isReady) {
      setIsSaving(true)
      try {
        if (isNew || !note) {
          const newNote = createGuestNote({
            title,
            content,
            color,
            scheduledDelete,
          })
          addNote(newNote)
          toast({ title: 'Note created' })
          onSave()
          onClose()
        } else {
          const updatedNote = updateGuestNote(note.id, {
            title,
            content,
            color,
            scheduledDelete,
          })
          updateNote(note.id, updatedNote)
        }
      } finally {
        setIsSaving(false)
      }
      return
    }

    if (
      !encryptionKey ||
      !user ||
      !isReady ||
      (!isNew && decryptedFingerprintRef.current !== noteFingerprint)
    ) return
    
    setIsSaving(true)
    try {
      // Encrypt title & content separately using helper which generates unique IVs
      const { ciphertext: encryptedTitle, iv: ivTitle } = await encrypt(title, encryptionKey)
      const { ciphertext: encryptedContent, iv: ivContent } = await encrypt(content, encryptionKey)

      if (isNew || !note) {
        // Create new note
        const newNote = await createNoteOfflineFirst(user.id, {
          encryptedContent,
          encryptedTitle,
          ivTitle,
          ivContent,
          color,
          scheduledDelete: scheduledDelete || undefined,
        })
        addNote(newNote)
        toast({ title: 'Note created' })
        onSave()
        onClose()
      } else {
        // Update existing note
        const updatedNote = await updateNoteOfflineFirst(user.id, note.id, {
          encryptedContent,
          encryptedTitle,
          ivTitle,
          ivContent,
          color,
          scheduledDelete,
        })
        updateNote(note.id, updatedNote)
        
        // Emit real-time update (include per-field IVs)
        if (!note.id.startsWith('local-') && !hasPendingMutation(user.id, note.id)) {
          emitNoteUpdate({
            noteId: note.id,
            encryptedContent,
            encryptedTitle,
            ivTitle,
            ivContent,
          })
        }
      }
    } catch (err) {
      toast({
        title: 'Save Error',
        description: 'Failed to save note',
        variant: 'destructive',
      })
    } finally {
      setIsSaving(false)
    }
  }, [encryptionKey, user, isGuest, isReady, noteFingerprint, title, content, color, scheduledDelete, note, isNew, addNote, updateNote, onSave, onClose])

  // Debounced save for existing notes
  useEffect(() => {
    if (isNew || !note || !isReady || decryptedFingerprintRef.current !== noteFingerprint) return
    
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current)
    }
    
    saveTimeoutRef.current = setTimeout(() => {
      autoSave()
    }, 1000)
    
    return () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current)
      }
    }
  }, [title, content, color, scheduledDelete, isReady, isNew, note, noteFingerprint])

  const handleTogglePin = async () => {
    if (!note) return
    try {
      if (isGuest) {
        const updated = updateGuestNote(note.id, { isPinned: !note.isPinned })
        updateNote(note.id, updated)
        return
      }
      const updated = await updateNoteOfflineFirst(user!.id, note.id, { isPinned: !note.isPinned })
      updateNote(note.id, { ...updated, isPinned: !note.isPinned })
    } catch (err) {
      toast({ title: 'Error', description: 'Failed to pin note', variant: 'destructive' })
    }
  }

  const handleToggleArchive = async () => {
    if (!note) return
    try {
      if (isGuest) {
        const updated = updateGuestNote(note.id, { isArchived: !note.isArchived })
        updateNote(note.id, updated)
        onSave()
        onClose()
        return
      }
      const updated = await updateNoteOfflineFirst(user!.id, note.id, { isArchived: !note.isArchived })
      updateNote(note.id, { ...updated, isArchived: !note.isArchived })
      onSave()
      onClose()
    } catch (err) {
      toast({ title: 'Error', description: 'Failed to archive note', variant: 'destructive' })
    }
  }

  const handleDelete = async () => {
    if (!note) return
    if (!confirm('Are you sure you want to delete this note?')) return
    try {
      if (isGuest) {
        deleteGuestNote(note.id)
        removeNote(note.id)
        onClose()
        return
      }
      await deleteNoteOfflineFirst(user!.id, note.id)
      removeNote(note.id)
      onClose()
    } catch (err) {
      toast({ title: 'Error', description: 'Failed to delete note', variant: 'destructive' })
    }
  }

  const handleShare = async () => {
    if (!note || !encryptionKey || isGuest) return

    try {
      // Decrypt the note with the owner's key (prefer per-field IVs)
      const titleIv = (note as any).ivTitle ?? note.iv
      const contentIv = (note as any).ivContent ?? note.iv
      const decryptedTitle = await decrypt(note.encryptedTitle, titleIv, encryptionKey)
      const decryptedContent = await decrypt(note.encryptedContent, contentIv, encryptionKey)

      // Generate a new share key and import it
      const newShareKey = generateShareKey()
      const shareKeyObj = await importShareKey(newShareKey)

      // Encrypt shared title/content with per-field IVs using the share key
      const { ciphertext: sharedEncryptedTitle, iv: shareIvTitle } = await encrypt(decryptedTitle, shareKeyObj)
      const { ciphertext: sharedEncryptedContent, iv: shareIvContent } = await encrypt(decryptedContent, shareKeyObj)

      // Hash the share key for verification & encrypt it with owner's key
      const keyVerifier = await hashKey(newShareKey)
      const { ciphertext: encryptedShareKey } = await encrypt(newShareKey, encryptionKey)

      // Create share link on server
      const result = await shareApi.createShareLink(note.id, {
        encryptedShareKey,
        shareKeyVerifier: keyVerifier,
        sharedEncryptedTitle,
        sharedEncryptedContent,
        shareIvTitle,
        shareIvContent,
        deleteOnView,
      })

      setShareKey(newShareKey)
      setShareLink(`${window.location.origin}/shared/${result.shareId}`)
      setShowShareDialog(true)
      updateNote(note.id, { shareId: result.shareId })
    } catch (err) {
      console.error('Share error:', err)
      toast({
        title: 'Error',
        description: 'Failed to create share link',
        variant: 'destructive',
      })
    }
  }

  const handleCopyShareKey = () => {
    navigator.clipboard.writeText(shareKey)
    setCopiedKey(true)
    setTimeout(() => setCopiedKey(false), 2000)
  }

  const handleCopyShareLink = () => {
    navigator.clipboard.writeText(shareLink)
    setCopiedLink(true)
    setTimeout(() => setCopiedLink(false), 2000)
  }

  const handleSaveNew = () => {
    if (isNew && (title || content)) {
      autoSave()
    } else {
      onClose()
    }
  }

  return (
    <>
      <Dialog open={true} onOpenChange={() => isNew ? handleSaveNew() : onClose()}>
        <DialogContent 
          className="sm:max-w-2xl max-h-[90vh] overflow-hidden flex flex-col"
          style={{ backgroundColor: displayColor }}
        >
          <DialogHeader className="flex flex-row items-center justify-between space-y-0">
            {/* Accessible title for screen readers */}
            <DialogTitle className="sr-only">Note Editor</DialogTitle>
            <DialogDescription className="sr-only">Create or edit a note, including title, content, color, and deletion settings.</DialogDescription>

            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Title"
              className="text-lg font-semibold bg-transparent border border-gray-600  focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-2 px-4 outline-none"
            />
            <div className="flex items-center gap-1">
              {isSaving && <span className="text-xs text-muted-foreground">Saving...</span>}
              {!isNew && note && !isGuest && (
                <>
                  <Button size="icon" variant="ghost" onClick={handleTogglePin}>
                    {note.isPinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
                  </Button>
                  <Button size="icon" variant="ghost" onClick={handleShare}>
                    <Share2 className="h-4 w-4" />
                  </Button>
                </>
              )}
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto">
            <Textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Take a note..."
              className="h-[300px] text-lg font-semibold bg-transparent border border-gray-600 focus:border-primary focus-visible:border-primary focus:ring-4 focus-visible:ring-4 focus:ring-primary/60 focus-visible:ring-primary/60 focus:ring-offset-2 px-4 outline-none"
            />
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-border/40">
            <div className="flex items-center gap-2">
              {/* Color picker */}
              <Popover>
                <PopoverTrigger asChild>
                  <Button size="icon" variant="ghost">
                    <Palette className="h-4 w-4" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-2">
                  <div className="flex gap-1">
                    {NOTE_COLORS.map((c) => (
                      <Button
                        key={c.value}
                        className={cn(
                          "w-6 h-6 rounded-full border-2 transition-transform hover:scale-110",
                          color === c.value && "ring-2 ring-primary ring-offset-2"
                        )}
                        style={{ backgroundColor: isDarkMode ? c.darkValue : c.value }}
                        onClick={() => setColor(c.value)}
                      />
                    ))}
                  </div>
                </PopoverContent>
              </Popover>

              {/* Scheduled delete */}
              <Popover>
                <PopoverTrigger asChild>
                  <Button size="icon" variant="ghost" className={scheduledDelete ? "text-destructive" : ""}>
                    <Clock className="h-4 w-4" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-3">
                  <div className="space-y-2">
                    <p className="text-sm font-medium">Schedule Deletion</p>
                    <Input
                      type="datetime-local"
                      value={scheduledDelete ? format(new Date(scheduledDelete), "yyyy-MM-dd'T'HH:mm") : ''}
                      onChange={(e) => setScheduledDelete(e.target.value ? new Date(e.target.value).toISOString() : null)}
                      min={format(new Date(), "yyyy-MM-dd'T'HH:mm")}
                    />
                    {scheduledDelete && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setScheduledDelete(null)}
                        className="w-full"
                      >
                        Clear
                      </Button>
                    )}
                  </div>
                </PopoverContent>
              </Popover>

              {!isNew && note && (
                <>
                  <Button size="icon" variant="ghost" onClick={handleToggleArchive}>
                    {note.isArchived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                  </Button>
                  <Button size="icon" variant="ghost" className="text-destructive" onClick={handleDelete}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </>
              )}
            </div>

            <Button onClick={handleSaveNew}>
              {isNew ? 'Save' : 'Close'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Share Dialog */}
      <Dialog open={showShareDialog} onOpenChange={setShowShareDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Share2 className="h-5 w-5" />
              Share Note
            </DialogTitle>
            <DialogDescription className="sr-only">Share this note — includes the share link and encryption key. Keep the key secure.</DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            <div className="p-4 bg-muted rounded-lg space-y-3">
              <div>
                <p className="text-sm font-medium mb-1">Share Link</p>
                <div className="flex gap-2">
                  <Input value={shareLink} readOnly className="font-mono text-xs" />
                  <Button size="icon" variant="outline" onClick={handleCopyShareLink}>
                    {copiedLink ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  </Button>
                </div>
              </div>
              
              <div>
                <p className="text-sm font-medium mb-1">Encryption Key (Share this securely!)</p>
                <div className="flex gap-2">
                  <Input value={shareKey} readOnly className="font-mono text-xs" type="password" />
                  <Button size="icon" variant="outline" onClick={handleCopyShareKey}>
                    {copiedKey ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  </Button>
                </div>
              </div>
            </div>
            
            <div className="flex items-center gap-2 p-3 bg-muted/50 rounded-lg">
              <input
                type="checkbox"
                id="deleteOnView"
                checked={deleteOnView}
                onChange={(e) => setDeleteOnView(e.target.checked)}
                className="h-4 w-4 rounded border-gray-300"
              />
              <label htmlFor="deleteOnView" className="text-sm cursor-pointer">
                Delete note after first view (self-destruct)
              </label>
            </div>
            
            <div className="text-sm text-muted-foreground space-y-1">
              <p>⚠️ <strong>Important:</strong></p>
              <ul className="list-disc list-inside">
                <li>Share the encryption key separately and securely</li>
                <li>Anyone with the link AND key can access this note</li>
                <li>The key is required to decrypt the note content</li>
              </ul>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
