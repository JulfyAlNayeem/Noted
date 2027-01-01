import { notesApi } from '@/lib/api'
import type { Note } from '@/stores/notes-store'
import axios from 'axios'

type CreatePayload = Parameters<typeof notesApi.create>[0]
type UpdatePayload = Parameters<typeof notesApi.update>[1]

type PendingMutation =
  | { id: string; type: 'create'; noteId: string; payload: CreatePayload; attempted?: boolean }
  | { id: string; type: 'update'; noteId: string; payload: UpdatePayload }
  | { id: string; type: 'delete'; noteId: string }

interface OfflineState {
  notes: Note[]
  outbox: PendingMutation[]
}

const STORAGE_PREFIX = 'noted-offline-v1:'
const inFlight = new Set<string>()
const activeFlushes = new Map<string, Promise<void>>()

function storageKey(userId: string) {
  return `${STORAGE_PREFIX}${userId}`
}

function readState(userId: string): OfflineState {
  const raw = localStorage.getItem(storageKey(userId))
  if (!raw) return { notes: [], outbox: [] }

  try {
    const parsed = JSON.parse(raw) as Partial<OfflineState>
    return {
      notes: Array.isArray(parsed.notes) ? parsed.notes : [],
      outbox: Array.isArray(parsed.outbox) ? parsed.outbox : [],
    }
  } catch {
    return { notes: [], outbox: [] }
  }
}

function writeState(userId: string, state: OfflineState) {
  localStorage.setItem(storageKey(userId), JSON.stringify(state))
}

function notifySyncChanged(userId: string, remappedNote?: { oldId: string; note: Note }) {
  window.dispatchEvent(
    new CustomEvent('notes-sync-changed', { detail: { userId, remappedNote } }),
  )
}

function notifyApiStatus(userId: string, available: boolean) {
  window.dispatchEvent(
    new CustomEvent('notes-api-status', { detail: { userId, available } }),
  )
}

function mutationId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

export function getPendingMutationCount(userId: string) {
  return readState(userId).outbox.length
}

export function hasPendingMutation(userId: string, noteId: string) {
  return readState(userId).outbox.some((mutation) => mutation.noteId === noteId)
}

export function getCachedNotes(userId: string, archived?: boolean) {
  const notes = readState(userId).notes
  return archived === undefined ? notes : notes.filter((note) => note.isArchived === archived)
}

function applyUpdate(note: Note, payload: UpdatePayload): Note {
  return { ...note, ...payload, updatedAt: new Date().toISOString() }
}

export async function createNoteOfflineFirst(userId: string, payload: CreatePayload) {
  const state = readState(userId)
  const now = new Date().toISOString()
  const id = `local-${mutationId()}`
  const note: Note = {
    id,
    encryptedTitle: payload.encryptedTitle,
    encryptedContent: payload.encryptedContent,
    iv: payload.iv ?? payload.ivContent ?? payload.ivTitle ?? '',
    ivTitle: payload.ivTitle,
    ivContent: payload.ivContent,
    color: payload.color ?? '#ffffff',
    isPinned: false,
    isArchived: false,
    scheduledDelete: payload.scheduledDelete ?? null,
    shareId: null,
    createdAt: now,
    updatedAt: now,
  }

  state.notes = [note, ...state.notes]
  state.outbox.push({ id: mutationId(), type: 'create', noteId: id, payload })
  writeState(userId, state)
  notifySyncChanged(userId)

  try {
    await flushPendingNotes(userId)
  } catch {
    // Keep the encrypted note and its mutation in the outbox for a later retry.
  }

  return readState(userId).notes.find((item) => item.id === id || item.encryptedTitle === note.encryptedTitle) ?? note
}

export async function updateNoteOfflineFirst(userId: string, noteId: string, payload: UpdatePayload) {
  const state = readState(userId)
  const index = state.notes.findIndex((note) => note.id === noteId)
  if (index < 0) throw new Error('This note is not available in the local cache.')

  state.notes[index] = applyUpdate(state.notes[index], payload)
  const pendingCreate = state.outbox.find(
    (item): item is Extract<PendingMutation, { type: 'create' }> =>
      item.type === 'create' && item.noteId === noteId,
  )

  if (pendingCreate && !inFlight.has(pendingCreate.id)) {
    const { isPinned, isArchived, scheduledDelete, ...createFields } = payload
    const mergedPayload: CreatePayload = { ...pendingCreate.payload, ...createFields }
    if (scheduledDelete !== undefined) {
      mergedPayload.scheduledDelete = scheduledDelete ?? undefined
    }
    pendingCreate.payload = mergedPayload
    if (isPinned !== undefined || isArchived !== undefined) {
      state.outbox.push({
        id: mutationId(),
        type: 'update',
        noteId,
        payload: { isPinned, isArchived },
      })
    }
  } else {
    const lastUpdate = [...state.outbox].reverse().find(
      (item): item is Extract<PendingMutation, { type: 'update' }> =>
        item.type === 'update' && item.noteId === noteId,
    )
    if (lastUpdate && !inFlight.has(lastUpdate.id)) {
      lastUpdate.payload = { ...lastUpdate.payload, ...payload }
    } else {
      state.outbox.push({ id: mutationId(), type: 'update', noteId, payload })
    }
  }
  writeState(userId, state)
  notifySyncChanged(userId)

  try {
    await flushPendingNotes(userId)
  } catch {
    // Keep the latest encrypted note state queued for the next connection.
  }

  return readState(userId).notes.find((item) => item.id === noteId) ?? state.notes[index]
}

export async function deleteNoteOfflineFirst(userId: string, noteId: string) {
  const state = readState(userId)
  state.notes = state.notes.filter((note) => note.id !== noteId)

  const pendingCreate = state.outbox.find(
    (item): item is Extract<PendingMutation, { type: 'create' }> =>
      item.type === 'create' && item.noteId === noteId,
  )
  if (pendingCreate && !inFlight.has(pendingCreate.id)) {
    state.outbox = state.outbox.filter((item) => item.noteId !== noteId)
  } else {
    state.outbox = state.outbox.filter(
      (item) => item.noteId !== noteId || item.type === 'create',
    )
    state.outbox.push({ id: mutationId(), type: 'delete', noteId })
  }
  writeState(userId, state)
  notifySyncChanged(userId)

  try {
    await flushPendingNotes(userId)
  } catch {
    // The note stays deleted locally and the delete remains queued.
  }
}

async function findPreviouslyCreatedNote(payload: CreatePayload): Promise<Note | undefined> {
  const remoteNotes = (await notesApi.getAll()) as Note[]
  return remoteNotes.find(
    (note) =>
      note.encryptedTitle === payload.encryptedTitle &&
      note.encryptedContent === payload.encryptedContent &&
      (note.ivTitle ?? note.iv) === (payload.ivTitle ?? payload.iv) &&
      (note.ivContent ?? note.iv) === (payload.ivContent ?? payload.iv),
  )
}

async function flushUserOutbox(userId: string) {
  while (true) {
    const state = readState(userId)
    const mutation = state.outbox[0]
    if (!mutation) return

    inFlight.add(mutation.id)
    try {
      if (mutation.type === 'create') {
        let remote = mutation.attempted
          ? await findPreviouslyCreatedNote(mutation.payload)
          : undefined
        if (!remote) {
          const latest = readState(userId)
          latest.outbox = latest.outbox.map((item) =>
            item.id === mutation.id && item.type === 'create'
              ? { ...item, attempted: true }
              : item,
          )
          writeState(userId, latest)
          mutation.attempted = true
          remote = (await notesApi.create(mutation.payload)) as Note
        }
        const latest = readState(userId)
        latest.notes = latest.notes.map((note) =>
          note.id === mutation.noteId
            ? { ...remote, ...note, id: remote.id, createdAt: remote.createdAt }
            : note,
        )
        latest.outbox = latest.outbox
          .filter((item) => item.id !== mutation.id)
          .map((item) => item.noteId === mutation.noteId ? { ...item, noteId: remote.id } : item)
        writeState(userId, latest)
        const remappedNote = latest.notes.find((note) => note.id === remote.id) ?? remote
        notifySyncChanged(userId, { oldId: mutation.noteId, note: remappedNote })
      } else if (mutation.type === 'update') {
        const remote = (await notesApi.update(mutation.noteId, mutation.payload)) as Note
        const latest = readState(userId)
        const hasLaterMutation = latest.outbox.some(
          (item) => item.id !== mutation.id && item.noteId === mutation.noteId,
        )
        if (!hasLaterMutation) {
          latest.notes = latest.notes.map((note) =>
            note.id === mutation.noteId ? { ...note, ...remote } : note,
          )
        }
        latest.outbox = latest.outbox.filter((item) => item.id !== mutation.id)
        writeState(userId, latest)
      } else {
        try {
          await notesApi.delete(mutation.noteId)
        } catch (error) {
          if (!axios.isAxiosError(error) || error.response?.status !== 404) throw error
        }
        const latest = readState(userId)
        latest.notes = latest.notes.filter((note) => note.id !== mutation.noteId)
        latest.outbox = latest.outbox.filter((item) => item.id !== mutation.id)
        writeState(userId, latest)
      }
      if (mutation.type !== 'create') notifySyncChanged(userId)
    } finally {
      inFlight.delete(mutation.id)
    }
  }
}

export function flushPendingNotes(userId: string) {
  const active = activeFlushes.get(userId)
  if (active) return active

  const flush = flushUserOutbox(userId).finally(() => activeFlushes.delete(userId))
  activeFlushes.set(userId, flush)
  return flush
}

export async function loadNotesOfflineFirst(userId: string, archived: boolean) {
  try {
    await flushPendingNotes(userId)
  } catch {
    // A failed API request leaves the encrypted outbox untouched.
  }

  try {
    const remote = ((archived ? await notesApi.getArchived() : await notesApi.getAll()) as Note[])
    notifyApiStatus(userId, true)
    const state = readState(userId)
    const remoteIds = new Set(remote.map((note) => note.id))
    const pendingById = new Map<string, PendingMutation[]>()
    for (const mutation of state.outbox) {
      pendingById.set(mutation.noteId, [...(pendingById.get(mutation.noteId) ?? []), mutation])
    }

    const notes = new Map(remote.map((note) => [note.id, note]))
    state.notes = state.notes.filter((note) =>
      note.isArchived !== archived || remoteIds.has(note.id) || pendingById.has(note.id),
    )

    for (const cached of state.notes) {
      const pending = pendingById.get(cached.id) ?? []
      if (pending.some((item) => item.type === 'delete')) {
        notes.delete(cached.id)
      } else if (pending.length > 0) {
        if (cached.isArchived === archived) notes.set(cached.id, cached)
        else notes.delete(cached.id)
      }
    }

    for (const note of remote) {
      const existingIndex = state.notes.findIndex((cached) => cached.id === note.id)
      if (existingIndex < 0) state.notes.push(note)
      else if (!pendingById.has(note.id)) state.notes[existingIndex] = note
    }
    writeState(userId, state)
    return [...notes.values()]
  } catch (error) {
    notifyApiStatus(userId, false)
    const cached = getCachedNotes(userId, archived)
    if (cached.length > 0 || !navigator.onLine) return cached
    throw error
  }
}
