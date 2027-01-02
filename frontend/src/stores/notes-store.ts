import { create } from 'zustand'

export interface Note {
  id: string
  encryptedContent: string
  encryptedTitle: string
  iv: string
  // New per-field IV fields (optional, backcompat)
  ivTitle?: string
  ivContent?: string
  color: string
  isPinned: boolean
  isArchived: boolean
  scheduledDelete: string | null
  deletedAt?: string | null
  shareId: string | null
  createdAt: string
  updatedAt: string
  // Decrypted values (client-side only)
  title?: string
  content?: string
}

interface NotesState {
  notes: Note[]
  selectedNote: Note | null
  isLoading: boolean
  
  // Actions
  setNotes: (notes: Note[]) => void
  addNote: (note: Note) => void
  updateNote: (id: string, updates: Partial<Note>) => void
  replaceNoteId: (oldId: string, note: Note) => void
  removeNote: (id: string) => void
  setSelectedNote: (note: Note | null) => void
  setLoading: (loading: boolean) => void
}

export const useNotesStore = create<NotesState>((set) => ({
  notes: [],
  selectedNote: null,
  isLoading: false,
  
  setNotes: (notes) => set({ notes }),
  
  addNote: (note) => set((state) => ({
    notes: [note, ...state.notes],
  })),
  
  updateNote: (id, updates) => set((state) => ({
    notes: state.notes.map((note) =>
      note.id === id ? { ...note, ...updates } : note
    ),
    selectedNote: state.selectedNote?.id === id
      ? { ...state.selectedNote, ...updates }
      : state.selectedNote,
  })),

  replaceNoteId: (oldId, note) => set((state) => ({
    notes: state.notes.map((item) => item.id === oldId ? note : item),
    selectedNote: state.selectedNote?.id === oldId ? note : state.selectedNote,
  })),
  
  removeNote: (id) => set((state) => ({
    notes: state.notes.filter((note) => note.id !== id),
    selectedNote: state.selectedNote?.id === id ? null : state.selectedNote,
  })),
  
  setSelectedNote: (note) => set({ selectedNote: note }),
  
  setLoading: (isLoading) => set({ isLoading }),
}))
