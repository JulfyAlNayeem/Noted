import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '@/stores/auth-store'
import { useNotesStore } from '@/stores/notes-store'
import {
  flushPendingNotes,
  getPendingMutationCount,
  loadNotesOfflineFirst,
} from '@/lib/offline-notes'
import { connectSocket } from '@/lib/socket'
import { emptyGuestRecycleBin, exportGuestNotes, getGuestNotes, importGuestNotes } from '@/lib/guest-notes'
import { Header } from '@/components/Header'
import { NotesGrid } from '@/components/NotesGrid'
import type { Note } from '@/stores/notes-store'
import { notesApi } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Download, Upload, Archive, NotebookText, Trash2 } from 'lucide-react'

interface NotesPageProps {
  archived?: boolean
  deleted?: boolean
}

export function NotesPage({ archived = false, deleted = false }: NotesPageProps) {
  const { token, user, isGuest } = useAuthStore()
  const { notes, setNotes, setLoading, replaceNoteId } = useNotesStore()
  const queryClient = useQueryClient()
  const [isOnline, setIsOnline] = useState(() => navigator.onLine)
  const [apiAvailable, setApiAvailable] = useState(true)
  const [pendingCount, setPendingCount] = useState(0)

  // Connect to WebSocket on mount
  useEffect(() => {
    if (token) {
      const socket = connectSocket(token)
      
      // Listen for real-time updates
      socket.on('note-created', () => {
        queryClient.invalidateQueries({ queryKey: ['notes'] })
      })
      
      socket.on('note-deleted', () => {
        queryClient.invalidateQueries({ queryKey: ['notes'] })
      })
      
      socket.on('note-updated', () => {
        queryClient.invalidateQueries({ queryKey: ['notes'] })
      })
    }
  }, [token, queryClient])

  // Load from the API when available and use the encrypted local cache otherwise.
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['notes', isGuest ? 'guest' : user?.id, deleted ? 'deleted' : archived ? 'archived' : 'active'],
    enabled: isGuest || Boolean(user?.id),
    queryFn: () => isGuest
      ? Promise.resolve(getGuestNotes(deleted ? 'deleted' : archived ? 'archived' : 'active'))
      : deleted ? notesApi.getDeleted() : loadNotesOfflineFirst(user!.id, archived),
    refetchOnMount: 'always',
  })

  const refreshNotes = async () => {
    if (!isGuest) {
      await refetch()
      return
    }

    // Guest notes live in localStorage. Refresh all three cached views together so
    // route changes cannot briefly show an older active/archive/recycle-bin list.
    const views = ['active', 'archived', 'deleted'] as const
    for (const view of views) {
      const freshNotes = getGuestNotes(view)
      queryClient.setQueryData(['notes', 'guest', view], freshNotes)
      if ((deleted && view === 'deleted') || (!deleted && !archived && view === 'active') || (archived && view === 'archived')) {
        setNotes(freshNotes)
      }
    }
  }

  useEffect(() => {
    if (data) {
      setNotes(data)
    }
    setLoading(isLoading)
  }, [data, isLoading, setNotes, setLoading])

  useEffect(() => {
    if (!user?.id || isGuest) return

    const refreshPendingCount = () => setPendingCount(getPendingMutationCount(user.id))
    const sync = async () => {
      setIsOnline(navigator.onLine)
      if (navigator.onLine) {
        try {
          await flushPendingNotes(user.id)
          await queryClient.invalidateQueries({ queryKey: ['notes', user.id] })
        } catch {
          // The queue remains saved locally and retries on the next network event.
        }
      }
      refreshPendingCount()
    }
    const onOffline = () => {
      setIsOnline(false)
      refreshPendingCount()
    }
    const onSyncChanged = (event: Event) => {
      const detail = (event as CustomEvent<{
        userId?: string
        remappedNote?: { oldId: string; note: Note }
      }>).detail
      if (detail?.userId !== user.id) return
      if (detail.remappedNote) {
        replaceNoteId(detail.remappedNote.oldId, detail.remappedNote.note)
      }
      refreshPendingCount()
      void queryClient.invalidateQueries({ queryKey: ['notes', user.id] })
    }
    const onApiStatus = (event: Event) => {
      const detail = (event as CustomEvent<{ userId?: string; available?: boolean }>).detail
      if (detail?.userId === user.id && typeof detail.available === 'boolean') {
        setApiAvailable(detail.available)
      }
    }

    refreshPendingCount()
    window.addEventListener('online', sync)
    window.addEventListener('offline', onOffline)
    window.addEventListener('focus', sync)
    window.addEventListener('notes-sync-changed', onSyncChanged)
    window.addEventListener('notes-api-status', onApiStatus)
    const interval = window.setInterval(sync, 15000)
    void sync()

    return () => {
      window.removeEventListener('online', sync)
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('focus', sync)
      window.removeEventListener('notes-sync-changed', onSyncChanged)
      window.removeEventListener('notes-api-status', onApiStatus)
      window.clearInterval(interval)
    }
  }, [user?.id, isGuest, queryClient, replaceNoteId])

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container py-6">
        {!isGuest && (!isOnline || !apiAvailable || pendingCount > 0) && (
          <div
            role="status"
            className="mb-4 rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm text-muted-foreground"
          >
            {!isOnline
              ? 'Offline. Your encrypted notes and changes are saved on this device.'
              : !apiAvailable
                ? 'The server is unavailable. Your encrypted notes remain saved on this device.'
                : `${pendingCount} change${pendingCount === 1 ? '' : 's'} saved on this device and waiting to sync.`}
          </div>
        )}

        {isGuest && (
          <div
            role="status"
            className="mb-4 rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm text-muted-foreground"
          >
            Guest mode: notes are stored only on this device and are not encrypted. Register or sign in to encrypt and sync them.
          </div>
        )}

        {(archived || deleted) && (
          <div className="flex items-center gap-2 mb-6">
            {deleted ? <Trash2 className="h-5 w-5 text-muted-foreground" /> : <Archive className="h-5 w-5 text-muted-foreground" />}
            <h1 className="text-xl font-semibold">{deleted ? 'Recycle Bin' : 'Archived Notes'}</h1>
            {deleted && notes.length > 0 && <Button variant="destructive" size="sm" className="ml-auto" onClick={async () => {
              if (!confirm('Permanently delete every note in the recycle bin?')) return
              if (isGuest) emptyGuestRecycleBin()
              else await notesApi.emptyRecycleBin()
              await refreshNotes()
            }}>Empty recycle bin</Button>}
          </div>
        )}

        {isGuest && !archived && !deleted && (
          <div className="mb-4 flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => {
              const blob = new Blob([exportGuestNotes()], { type: 'application/json' })
              const url = URL.createObjectURL(blob)
              const anchor = document.createElement('a')
              anchor.href = url
              anchor.download = 'noted-guest-notes.json'
              anchor.click()
              URL.revokeObjectURL(url)
            }}><Download className="mr-2 h-4 w-4" />Export notes</Button>
            <Button variant="outline" size="sm" onClick={() => document.getElementById('guest-note-import')?.click()}><Upload className="mr-2 h-4 w-4" />Import notes</Button>
            <input id="guest-note-import" type="file" accept="application/json,.json" className="hidden" onChange={async (event) => {
              const file = event.target.files?.[0]
              if (!file) return
              try { importGuestNotes(await file.text()); await refreshNotes() }
              catch (error) { alert(error instanceof Error ? error.message : 'Could not import notes.') }
              event.target.value = ''
            }} />
          </div>
        )}
        
        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <div className="animate-pulse flex flex-col items-center">
              <NotebookText className="h-12 w-12 text-muted-foreground/50 mb-4" />
              <p className="text-muted-foreground">Loading notes...</p>
            </div>
          </div>
        ) : isError && notes.length === 0 ? (
          <div className="py-16 text-center text-muted-foreground">
            Could not reach the server and there are no notes saved on this device yet.
          </div>
        ) : (
          <NotesGrid notes={notes} onRefresh={refreshNotes} deleted={deleted} />
        )}
      </main>
    </div>
  )
}
