import * as SQLite from 'expo-sqlite';

import type { NoteRecord } from '@/lib/api';
import { notesApi } from '@/lib/api';

export type SyncOperation =
  | { type: 'create'; noteId: string; payload: CreateNotePayload }
  | { type: 'update'; noteId: string; payload: UpdateNotePayload }
  | { type: 'delete'; noteId: string };

export interface LocalNote extends NoteRecord {
  syncStatus: 'synced' | 'pending';
  localId: string;
}

type CreateNotePayload = {
  encryptedContent: string;
  encryptedTitle: string;
  ivTitle: string;
  ivContent: string;
  color: string;
  scheduledDelete?: string;
};

type UpdateNotePayload = {
  encryptedContent?: string;
  encryptedTitle?: string;
  ivTitle?: string;
  ivContent?: string;
  color?: string;
  isPinned?: boolean;
  isArchived?: boolean;
  scheduledDelete?: string | null;
};

let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function database(): Promise<SQLite.SQLiteDatabase> {
  if (!databasePromise) {
    databasePromise = (async () => {
      const db = await SQLite.openDatabaseAsync('noted.db');
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS local_notes (
          user_id TEXT NOT NULL,
          note_id TEXT NOT NULL,
          note_json TEXT NOT NULL,
          sync_status TEXT NOT NULL,
          PRIMARY KEY (user_id, note_id)
        );
        CREATE TABLE IF NOT EXISTS sync_outbox (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id TEXT NOT NULL,
          operation_json TEXT NOT NOT NULL,
          created_at TEXT NOT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS sync_outbox_user ON sync_outbox(user_id, id);
      `);
      return db;
    })();
  }
  return databasePromise;
}

function parseNote(value: string): LocalNote {
  return JSON.parse(value) as LocalNote;
}

export async function getLocalNotes(userId: string): Promise<LocalNote[]> {
  const db = await database();
  const rows = await db.getAllAsync<{ note_json: string }>(
    'SELECT note_json FROM local_notes WHERE user_id = ? ORDER BY note_json',
    userId,
  );
  return rows.map((row) => parseNote(row.note_json));
}

export async function upsertLocalNote(userId: string, note: LocalNote): Promise<void> {
  const db = await database();
  await db.runAsync(
    `INSERT INTO local_notes (user_id, note_id, note_json, sync_status)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id, note_id) DO UPDATE SET
       note_json = excluded.note_json,
       sync_status = excluded.sync_status`,
    userId,
    note.localId,
    JSON.stringify(note),
    note.syncStatus,
  );
}

export async function removeLocalNote(userId: string, noteId: string): Promise<void> {
  const db = await database();
  await db.runAsync(
    'DELETE FROM local_notes WHERE user_id = ? AND note_id = ?',
    userId,
    noteId,
  );
}

export async function replaceLocalNoteId(
  userId: string,
  oldNoteId: string,
  newNoteId: string,
): Promise<void> {
  const db = await database();
  await db.withTransactionAsync(async () => {
    const rows = await db.getAllAsync<{ note_json: string }>(
      'SELECT note_json FROM local_notes WHERE user_id = ? AND note_id = ?',
      userId,
      oldNoteId,
    );
    if (rows[0]) {
      const note = parseNote(rows[0].note_json);
      note.id = newNoteId;
      note.localId = newNoteId;
      await db.runAsync('DELETE FROM local_notes WHERE user_id = ? AND note_id = ?', userId, oldNoteId);
      await upsertLocalNote(userId, note);
    }

    const outbox = await db.getAllAsync<{ id: number; operation_json: string }>(
      'SELECT id, operation_json FROM sync_outbox WHERE user_id = ?',
      userId,
    );
    for (const row of outbox) {
      const operation = JSON.parse(row.operation_json) as SyncOperation;
      if (operation.noteId === oldNoteId) {
        operation.noteId = newNoteId;
        await db.runAsync(
          'UPDATE sync_outbox SET operation_json = ? WHERE id = ?',
          JSON.stringify(operation),
          row.id,
        );
      }
    }
  });
}

export async function enqueueOperation(userId: string, operation: SyncOperation): Promise<void> {
  const db = await database();
  await db.runAsync(
    'INSERT INTO sync_outbox (user_id, operation_json, created_at) VALUES (?, ?, ?)',
    userId,
    JSON.stringify(operation),
    new Date().toISOString(),
  );
}

export async function getOutboxLength(userId: string): Promise<number> {
  const db = await database();
  const row = await db.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) AS count FROM sync_outbox WHERE user_id = ?',
    userId,
  );
  return row?.count ?? 0;
}

async function nextOperation(
  db: SQLite.SQLiteDatabase,
  userId: string,
): Promise<{ id: number; operation: SyncOperation } | null> {
  const row = await db.getFirstAsync<{ id: number; operation_json: string }>(
    'SELECT id, operation_json FROM sync_outbox WHERE user_id = ? ORDER BY id LIMIT 1',
    userId,
  );
  if (!row) {
    return null;
  }
  return { id: row.id, operation: JSON.parse(row.operation_json) as SyncOperation };
}

export async function flushOutbox(userId: string): Promise<number> {
  const db = await database();
  let synced = 0;

  while (true) {
    const item = await nextOperation(db, userId);
    if (!item) {
      break;
    }

    try {
      if (item.operation.type === 'create') {
        const record = await notesApi.create(item.operation.payload);
        await replaceLocalNoteId(userId, item.operation.noteId, record.id);
        const local = (await getLocalNotes(userId)).find((note) => note.id === record.id);
        if (local) {
          await upsertLocalNote(userId, { ...local, ...record, syncStatus: 'synced' });
        }
      } else if (item.operation.type === 'update') {
        await notesApi.update(item.operation.noteId, item.operation.payload);
      } else {
        await notesApi.delete(item.operation.noteId);
      }

      await db.runAsync('DELETE FROM sync_outbox WHERE id = ?', item.id);
      synced += 1;
    } catch {
      break;
    }
  }

  return synced;
}

export async function clearUserLocalData(userId: string): Promise<void> {
  const db = await database();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM local_notes WHERE user_id = ?', userId);
    await db.runAsync('DELETE FROM sync_outbox WHERE user_id = ?', userId);
  });
}
