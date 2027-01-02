import { useEffect, useState } from 'react'
import { type Note } from '@/stores/notes-store'
import { useAuthStore } from '@/stores/auth-store'
import { NoteCard } from '@/components/NoteCard'
import { NoteEditor } from '@/components/NoteEditor'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NotebookText, Plus, Search } from 'lucide-react' 

interface NotesGridProps {
  notes: Note[]
  onRefresh: () => void
  deleted?: boolean
}

export function NotesGrid({ notes, onRefresh, deleted = false }: NotesGridProps) {
  const [selectedNote, setSelectedNote] = useState<Note | null>(null)
  const [isCreating, setIsCreating] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const user = useAuthStore((state) => state.user)

  useEffect(() => {
    const onSyncChanged = (event: Event) => {
      const detail = (event as CustomEvent<{
        userId?: string
        remappedNote?: { oldId: string; note: Note }
      }>).detail
      if (detail?.userId !== user?.id || !detail.remappedNote) return
      const { oldId, note: remappedNote } = detail.remappedNote
      setSelectedNote((current) =>
        current?.id === oldId
          ? { ...current, id: remappedNote.id }
          : current,
      )
    }
    window.addEventListener('notes-sync-changed', onSyncChanged)
    return () => window.removeEventListener('notes-sync-changed', onSyncChanged)
  }, [user?.id])

  const pinnedNotes = notes.filter(n => n.isPinned)
  const unpinnedNotes = notes.filter(n => !n.isPinned)

  // Simple client-side search (searches decrypted titles/content stored in component state)
  // Note: In production, you might want a more sophisticated approach
  const filteredPinned = pinnedNotes
  const filteredUnpinned = unpinnedNotes

  return (
    <div className="space-y-6">
      {/* Search and Create */}
      {!deleted && <div className="flex gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search notes..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>
        <Button onClick={() => setIsCreating(true)} className="gap-2">
          <Plus className="h-4 w-4" />
          New Note
        </Button>
      </div>}

      {/* Empty State */}
      {notes.length === 0 && (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <NotebookText className="h-16 w-16 text-muted-foreground/50 mb-4" />
          <h3 className="text-lg font-medium mb-2">No notes yet</h3>
          <p className="text-muted-foreground mb-4">
            Create your first secure note
          </p>
          {!deleted && <Button onClick={() => setIsCreating(true)} className="gap-2">
            <Plus className="h-4 w-4" />
            Create Note
          </Button>}
        </div>
      )}

      {/* Pinned Notes */}
      {filteredPinned.length > 0 && (
        <div>
          <h2 className="text-sm font-medium text-muted-foreground uppercase tracking-wide mb-3">
            Pinned
          </h2>
          <div className="columns-1 sm:columns-2 md:columns-3 lg:columns-4 xl:columns-5 gap-4 space-y-4">
            {filteredPinned.map((note) => (
              <div key={note.id} className="break-inside-avoid mb-4">
                <NoteCard
                  note={note}
                  onClick={() => setSelectedNote(note)}
                  onUpdate={onRefresh}
                  deleted={deleted}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Other Notes */}
      {filteredUnpinned.length > 0 && (
        <div>
          {filteredPinned.length > 0 && (
            <h2 className="text-sm font-medium text-muted-foreground uppercase tracking-wide mb-3">
              Others
            </h2>
          )}
          <div className="columns-1 sm:columns-2 md:columns-3 lg:columns-4 xl:columns-5 gap-4 space-y-4">
            {filteredUnpinned.map((note) => (
              <div key={note.id} className="break-inside-avoid mb-4">
                <NoteCard
                  note={note}
                  onClick={() => setSelectedNote(note)}
                  onUpdate={onRefresh}
                  deleted={deleted}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Note Editor Modal */}
      {!deleted && selectedNote && (
        <NoteEditor
          note={selectedNote}
          onClose={() => setSelectedNote(null)}
          onSave={onRefresh}
        />
      )}

      {/* Create New Note Modal */}
      {!deleted && isCreating && (
        <NoteEditor
          note={null}
          isNew
          onClose={() => setIsCreating(false)}
          onSave={onRefresh}
        />
      )}
    </div>
  )
}
