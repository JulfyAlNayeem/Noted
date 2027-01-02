import { notesApi } from '@/lib/api'
import { encrypt } from '@/lib/encryption'
import type { Note } from '@/stores/notes-store'

const GUEST_NOTES_KEY = 'noted-guest-notes-v1'

function readGuestNotes(): Note[] {
  const raw = localStorage.getItem(GUEST_NOTES_KEY)
  if (!raw) return []

  try {
    const notes = JSON.parse(raw)
    if (!Array.isArray(notes)) return []
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000
    const retained = notes.filter((note) => !note.deletedAt || new Date(note.deletedAt).getTime() > cutoff)
    if (retained.length !== notes.length) writeGuestNotes(retained)
    return retained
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

export function getGuestNotes(view: 'active' | 'archived' | 'deleted' = 'active') {
  return readGuestNotes().filter((note) => view === 'deleted' ? Boolean(note.deletedAt) : !note.deletedAt && note.isArchived === (view === 'archived'))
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
  writeGuestNotes(readGuestNotes().map((note) => note.id === id ? { ...note, deletedAt: new Date().toISOString() } : note))
}

export function restoreGuestNote(id: string) {
  writeGuestNotes(readGuestNotes().map((note) => note.id === id ? { ...note, deletedAt: null } : note))
}

export function permanentlyDeleteGuestNote(id: string) {
  writeGuestNotes(readGuestNotes().filter((note) => note.id !== id))
}

export function emptyGuestRecycleBin() {
  writeGuestNotes(readGuestNotes().filter((note) => !note.deletedAt))
}

export function exportGuestNotes() {
  return JSON.stringify({ format: 'noted-guest-notes', version: 1, notes: readGuestNotes() }, null, 2)
}

export function importGuestNotes(raw: string) {
  const parsed = JSON.parse(raw)
  if (parsed?.format !== 'noted-guest-notes' || parsed?.version !== 1 || !Array.isArray(parsed.notes)) {
    throw new Error('This file is not a supported Noted guest notes export.')
  }
  const existing = readGuestNotes()
  const seen = new Set(existing.map((note) => note.id))
  const incoming = parsed.notes.filter((note: Note) => note && typeof note.title === 'string' && typeof note.content === 'string')
    .map((note: Note) => ({ ...note, id: seen.has(note.id) ? guestNoteId() : note.id }))
  writeGuestNotes([...incoming, ...existing])
  return incoming.length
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
