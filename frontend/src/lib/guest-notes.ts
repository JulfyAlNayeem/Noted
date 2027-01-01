import { notesApi } from '@/lib/api'
import { encrypt } from '@/lib/encryption'
import type { Note } from '@/stores/notes-store'

const GUEST_NOTES_KEY = 'noted-guest-notes-v1'

function readGuestNotes(): Note[] {
  const raw = localStorage.getItem(GUEST_NOTES_KEY)
  if (!raw) return []

  try {
    const notes = JSON.parse(raw)
    return Array.isArray(notes) ? notes : []
  } catch {
    return []
  }
}

function writeGuestNotes(notes: Note[]) {
  localStorage.setItem(GUEST_NOTES_KEY, JSON.stringify(notes))
}

function guestNoteId() {
  return `guest-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

export function getGuestNotes(archived = false) {
  return readGuestNotes().filter((note) => note.isArchived === archived)
}

export function createGuestNote(data: {
  title: string
  content: string
  color?: string
  scheduledDelete?: string | null
}) {
  const now = new Date().toISOString()
  const note: Note = {
    id: guestNoteId(),
    encryptedTitle: '',
    encryptedContent: '',
    iv: '',
    color: data.color ?? '#ffffff',
    isPinned: false,
    isArchived: false,
    scheduledDelete: data.scheduledDelete ?? null,
    shareId: null,
    createdAt: now,
    updatedAt: now,
    title: data.title,
    content: data.content,
  }

  writeGuestNotes([note, ...readGuestNotes()])
  return note
}

export function updateGuestNote(id: string, updates: Partial<Note>) {
  const notes = readGuestNotes()
  const index = notes.findIndex((note) => note.id === id)
  if (index < 0) throw new Error('Guest note was not found.')

  notes[index] = { ...notes[index], ...updates, updatedAt: new Date().toISOString() }
  writeGuestNotes(notes)
  return notes[index]
}

export function deleteGuestNote(id: string) {
  writeGuestNotes(readGuestNotes().filter((note) => note.id !== id))
}

export async function migrateGuestNotes(encryptionKey: CryptoKey) {
  const guestNotes = readGuestNotes()
  if (guestNotes.length === 0) return

  for (const note of guestNotes) {
    const { ciphertext: encryptedTitle, iv: ivTitle } = await encrypt(note.title ?? '', encryptionKey)
    const { ciphertext: encryptedContent, iv: ivContent } = await encrypt(note.content ?? '', encryptionKey)

    await notesApi.create({
      encryptedTitle,
      encryptedContent,
      ivTitle,
      ivContent,
      color: note.color,
      scheduledDelete: note.scheduledDelete ?? undefined,
    })
  }

  localStorage.removeItem(GUEST_NOTES_KEY)
}
