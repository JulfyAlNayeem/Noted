import { useState, useEffect } from 'react'
import { useAuthStore } from '@/stores/auth-store'
import { useNotesStore, type Note } from '@/stores/notes-store'
import { useThemeStore } from '@/stores/theme-store'
import { decrypt } from '@/lib/encryption'
import {
  deleteNoteOfflineFirst,
  updateNoteOfflineFirst,
} from '@/lib/offline-notes'
import {
  deleteGuestNote,
  permanentlyDeleteGuestNote,
  restoreGuestNote,
  updateGuestNote,
} from '@/lib/guest-notes'
import { notesApi } from '@/lib/api'
import { cn, NOTE_COLORS } from '@/lib/utils'
import { Button } from '@/components/ui/button'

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
  RotateCcw,
} from 'lucide-react'
import { format } from 'date-fns'
import { toast } from '@/components/ui/use-toast'

interface NoteCardProps {
  note: Note
  onClick: () => void
  onUpdate: () => void
  deleted?: boolean
}

export function NoteCard({ note, onClick, onUpdate, deleted = false }: NoteCardProps) {
  const { encryptionKey, user, isGuest } = useAuthStore()
  const { theme } = useThemeStore()
  const { updateNote, removeNote } = useNotesStore()
  const [decryptedTitle, setDecryptedTitle] = useState('')
  const [decryptedContent, setDecryptedContent] = useState('')
  const [isDecrypting, setIsDecrypting] = useState(true)

  const isDarkMode = theme !== 'light'
  const noteColor = NOTE_COLORS.find(c => c.value === note.color || c.darkValue === note.color)
  const displayColor = isDarkMode ? (noteColor?.darkValue || NOTE_COLORS[0].darkValue) : (noteColor?.value || NOTE_COLORS[0].value)
  
  // Generate consistent line clamp based on note id for varied card heights
  const lineClamp = (() => {
    const hash = note.id.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0)
    const options = [5, 7, 10, 12, 15]
    return options[hash % options.length]
  })()

  useEffect(() => {
    async function decryptNote() {
      if (isGuest) {
        setDecryptedTitle(note.title ?? '')
        setDecryptedContent(note.content ?? '')
        setIsDecrypting(false)
        return
      }
      if (!encryptionKey) return
      setIsDecrypting(true)
      try {
        const titleIv = (note as any).ivTitle ?? note.iv
        const contentIv = (note as any).ivContent ?? note.iv
        const title = await decrypt(note.encryptedTitle, titleIv, encryptionKey)
        const content = await decrypt(note.encryptedContent, contentIv, encryptionKey)
        setDecryptedTitle(title)
        setDecryptedContent(content)
      } catch (err) {
        console.error('Decryption error for note:', note.id, err)
        setDecryptedTitle('Unable to decrypt')
        setDecryptedContent('This note may have been encrypted with a different key.')
      } finally {
        setIsDecrypting(false)
      }
    }
    decryptNote()
  }, [note, encryptionKey, isGuest])

  const handleTogglePin = async (e: React.MouseEvent) => {
    e.stopPropagation()
    try {
      if (isGuest) {
        updateGuestNote(note.id, { isPinned: !note.isPinned })
        onUpdate()
        return
      }
      const updated = await updateNoteOfflineFirst(user!.id, note.id, { isPinned: !note.isPinned })
      updateNote(note.id, { ...updated, isPinned: !note.isPinned })
    } catch (err) {
      toast({ title: 'Error', description: 'Failed to pin note', variant: 'destructive' })
    }
  }

  const handleToggleArchive = async (e: React.MouseEvent) => {
    e.stopPropagation()
    try {
      if (isGuest) {
        updateGuestNote(note.id, { isArchived: !note.isArchived })
        onUpdate()
        return
      }
      const updated = await updateNoteOfflineFirst(user!.id, note.id, { isArchived: !note.isArchived })
      updateNote(note.id, { ...updated, isArchived: !note.isArchived })
      onUpdate()
    } catch (err) {
      toast({ title: 'Error', description: 'Failed to archive note', variant: 'destructive' })
    }
  }

  const handleDelete = async (e: React.MouseEvent) => {
    e.stopPropagation()
    if (!confirm('Are you sure you want to delete this note?')) return
    try {
      if (isGuest) {
        deleteGuestNote(note.id)
        removeNote(note.id)
        onUpdate()
        return
      }
      await deleteNoteOfflineFirst(user!.id, note.id)
      removeNote(note.id)
      onUpdate()
    } catch (err) {
      toast({ title: 'Error', description: 'Failed to delete note', variant: 'destructive' })
    }
  }

  const handleColorChange = async (color: string) => {
    try {
      if (isGuest) {
        updateGuestNote(note.id, { color })
        onUpdate()
        return
      }
      const updated = await updateNoteOfflineFirst(user!.id, note.id, { color })
      updateNote(note.id, { ...updated, color })
    } catch (err) {
      toast({ title: 'Error', description: 'Failed to change color', variant: 'destructive' })
    }
  }

  const handleRestore = async (e: React.MouseEvent) => {
    e.stopPropagation()
    if (isGuest) restoreGuestNote(note.id)
    else await notesApi.restore(note.id)
    onUpdate()
  }

  const handlePermanentDelete = async (e: React.MouseEvent) => {
    e.stopPropagation()
    if (!confirm('Permanently delete this note?')) return
    if (isGuest) permanentlyDeleteGuestNote(note.id)
    else await notesApi.permanentlyDelete(note.id)
    removeNote(note.id)
    onUpdate()
  }

  return (
    <div
      onClick={onClick}
      className={cn(
        "group relative rounded-xl border border-border/40 p-4 cursor-pointer transition-all",
        "hover:shadow-md hover:border-border",
        note.isPinned && "ring-1 ring-primary/30"
      )}
      style={{ backgroundColor: displayColor }}
    >
      {/* Pin indicator */}
      {note.isPinned && (
        <Pin className="absolute top-3 right-3 h-3.5 w-3.5 text-primary/70 fill-primary/70" />
      )}

      {/* Title */}
      <h3 className="font-semibold text-foreground line-clamp-2 mb-2 pr-6 text-base">
        {isDecrypting ? '...' : decryptedTitle || 'Untitled'}
      </h3>

      {/* Content preview */}
      <p 
        className="text-sm text-foreground/80 whitespace-pre-wrap leading-relaxed"
        style={{
          display: '-webkit-box',
          WebkitLineClamp: lineClamp,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden'
        }}
      >
        {isDecrypting ? 'Decrypting...' : decryptedContent}
      </p>

      {/* Scheduled delete indicator */}
      {note.scheduledDelete && (
        <div className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
          <Clock className="h-3 w-3" />
          Deletes {format(new Date(note.scheduledDelete), 'MMM d, yyyy')}
        </div>
      )}

      {/* Share indicator */}
      {note.shareId && (
        <div className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
          <Share2 className="h-3 w-3" />
          Shared
        </div>
      )}

      {/* Actions toolbar */}
      <div className="absolute bottom-0 left-0 right-0 p-2 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-end gap-0.5 bg-gradient-to-t from-black/5 to-transparent rounded-b-xl">
        {deleted ? <>
          <Button size="icon" variant="ghost" title="Restore note" className="h-8 w-8" onClick={handleRestore}><RotateCcw className="h-3.5 w-3.5" /></Button>
          <Button size="icon" variant="ghost" title="Delete permanently" className="h-8 w-8 text-destructive" onClick={handlePermanentDelete}><Trash2 className="h-3.5 w-3.5" /></Button>
        </> : <>
        <Button
          size="icon"
          variant="ghost"
          className="h-8 w-8 hover:bg-black/10"
          onClick={handleTogglePin}
        >
          {note.isPinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
        </Button>

        <Popover>
          <PopoverTrigger asChild>
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8 hover:bg-black/10"
              onClick={(e) => e.stopPropagation()}
            >
              <Palette className="h-3.5 w-3.5" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-2" onClick={(e) => e.stopPropagation()}>
            <div className="flex gap-1">
              {NOTE_COLORS.map((color) => (
                <Button
                  key={color.value}
                  className={cn(
                    "w-6 h-6 rounded-full border-2 transition-transform hover:scale-110",
                    note.color === color.value && "ring-2 ring-primary ring-offset-2"
                  )}
                  style={{ backgroundColor: isDarkMode ? color.darkValue : color.value }}
                  onClick={() => handleColorChange(color.value)}
                />
              ))}
            </div>
          </PopoverContent>
        </Popover>

        <Button
          size="icon"
          variant="ghost"
          className="h-8 w-8 hover:bg-black/10"
          onClick={handleToggleArchive}
        >
          {note.isArchived ? <ArchiveRestore className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
        </Button>

        <Button
          size="icon"
          variant="ghost"
          className="h-8 w-8 text-destructive hover:text-destructive hover:bg-black/10"
          onClick={handleDelete}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
        </>}
      </div>

      {/* Updated time */}
      <div className="mt-3 text-xs text-muted-foreground/70">
        {format(new Date(note.updatedAt), 'MMM d, h:mm a')}
      </div>
    </div>
  )
}
