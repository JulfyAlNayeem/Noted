import { useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '@/stores/auth-store'
import { useNotesStore } from '@/stores/notes-store'
import { notesApi } from '@/lib/api'
import { connectSocket } from '@/lib/socket'
import { Header } from '@/components/Header'
import { NotesGrid } from '@/components/NotesGrid'
import { Archive, NotebookText } from 'lucide-react'

interface NotesPageProps {
  archived?: boolean
}

export function NotesPage({ archived = false }: NotesPageProps) {
  const { token } = useAuthStore()
  const { notes, setNotes, setLoading } = useNotesStore()
  const queryClient = useQueryClient()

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

  // Fetch notes
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['notes', archived ? 'archived' : 'active'],
    queryFn: () => archived ? notesApi.getArchived() : notesApi.getAll(),
  })

  useEffect(() => {
    if (data) {
      setNotes(data)
    }
    setLoading(isLoading)
  }, [data, isLoading, setNotes, setLoading])

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container py-6">
        {archived && (
          <div className="flex items-center gap-2 mb-6">
            <Archive className="h-5 w-5 text-muted-foreground" />
            <h1 className="text-xl font-semibold">Archived Notes</h1>
          </div>
        )}
        
        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <div className="animate-pulse flex flex-col items-center">
              <NotebookText className="h-12 w-12 text-muted-foreground/50 mb-4" />
              <p className="text-muted-foreground">Loading notes...</p>
            </div>
          </div>
        ) : (
          <NotesGrid notes={notes} onRefresh={() => refetch()} />
        )}
      </main>
    </div>
  )
}
