import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ConfirmDialog } from '@/components/confirm-dialog';
import { NoteEditor } from '@/components/notes/note-editor';
import { NoteHeader } from '@/components/notes/note-header';
import { NoteCard } from '@/components/notes/note-card';
import type { DecryptedNote } from '@/components/notes/note-types';
import { getAuthErrorMessage, notesApi } from '@/lib/api';
import { decrypt } from '@/lib/encryption';
import {
  enqueueOperation,
  flushOutbox,
  getLocalNotes,
  upsertLocalNote,
  removeLocalNote,
  type LocalNote,
} from '@/lib/offline-notes';
import { connectSocket, disconnectSocket } from '@/lib/socket';
import { useAuth } from '@/providers/auth-provider';
import { useAppTheme } from '@/providers/theme-provider';

interface NotesScreenProps {
  archived?: boolean;
}

export function NotesScreen({ archived = false }: NotesScreenProps) {
  const { encryptionKey, token, user } = useAuth();
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const [notes, setNotes] = useState<DecryptedNote[]>([]);
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedNote, setSelectedNote] = useState<DecryptedNote | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<DecryptedNote | null>(null);
  const [busyNoteId, setBusyNoteId] = useState<string | null>(null);

  const loadNotes = useCallback(async () => {
    if (!encryptionKey || !user) {
      return;
    }

    setError(null);
    setIsRefreshing(true);
    try {
      await flushOutbox(user.id);
      const records = archived ? await notesApi.getArchived() : await notesApi.getAll();
      const localRecords = await getLocalNotes(user.id);
      const decoded = await Promise.all(
        records.map(async (note): Promise<DecryptedNote> => {
          try {
            const title = await decrypt(note.encryptedTitle, note.ivTitle ?? note.iv, encryptionKey);
            const content = await decrypt(
              note.encryptedContent,
              note.ivContent ?? note.iv,
              encryptionKey,
            );
            return { ...note, title, content };
          } catch {
            return {
              ...note,
              title: 'Unable to decrypt',
              content: 'This note may have been encrypted using a different key.',
              decryptionError: true,
            };
          }
        }),
      );
      const serverById = new Map(decoded.map((note) => [note.id, note]));
      for (const localNote of localRecords) {
        if (localNote.syncStatus === 'pending') {
          try {
            const title = await decrypt(
              localNote.encryptedTitle,
              localNote.ivTitle ?? localNote.iv,
              encryptionKey,
            );
            const content = await decrypt(
              localNote.encryptedContent,
              localNote.ivContent ?? localNote.iv,
              encryptionKey,
            );
            serverById.set(localNote.id, { ...localNote, title, content });
          } catch {
            serverById.set(localNote.id, {
              ...localNote,
              title: 'Unable to decrypt',
              content: 'This note could not be decrypted.',
              decryptionError: true,
            });
          }
        }
      }
      setNotes(Array.from(serverById.values()));
    } catch (loadError: unknown) {
      try {
        const localRecords = await getLocalNotes(user.id);
        const decoded = await Promise.all(
          localRecords.map(async (note): Promise<DecryptedNote> => {
            const title = await decrypt(
              note.encryptedTitle,
              note.ivTitle ?? note.iv,
              encryptionKey,
            );
            const content = await decrypt(
              note.encryptedContent,
              note.ivContent ?? note.iv,
              encryptionKey,
            );
            return { ...note, title, content };
          }),
        );
        setNotes(decoded);
        setError('Offline: showing locally saved notes. Changes will sync when online.');
      } catch {
        setError(getAuthErrorMessage(loadError, 'Could not load notes. Please try again.'));
      }
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [archived, encryptionKey, user]);

  useEffect(() => {
    void loadNotes();
  }, [loadNotes]);

  useEffect(() => {
    if (!user) {
      return;
    }

    const flush = () => {
      void flushOutbox(user.id).then((synced) => {
        if (synced > 0) {
          void loadNotes();
        }
      });
    };
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        flush();
      }
    });
    const interval = setInterval(flush, 15000);
    flush();
    return () => {
      subscription.remove();
      clearInterval(interval);
    };
  }, [loadNotes, user]);

  useEffect(() => {
    if (!token) {
      return;
    }
    const socket = connectSocket(token);
    const refreshNotes = () => {
      void loadNotes();
    };
    socket.on('note-created', refreshNotes);
    socket.on('note-deleted', refreshNotes);
    socket.on('note-updated', refreshNotes);
    socket.on('note-shared', refreshNotes);

    return () => {
      socket.off('note-created', refreshNotes);
      socket.off('note-deleted', refreshNotes);
      socket.off('note-updated', refreshNotes);
      socket.off('note-shared', refreshNotes);
      disconnectSocket();
    };
  }, [loadNotes, token]);

  const filteredNotes = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) {
      return notes;
    }
    return notes.filter(
      (note) =>
        note.title.toLocaleLowerCase().includes(query) ||
        note.content.toLocaleLowerCase().includes(query),
    );
  }, [notes, search]);

  const pinnedNotes = archived ? [] : filteredNotes.filter((note) => note.isPinned);
  const otherNotes = archived
    ? filteredNotes
    : filteredNotes.filter((note) => !note.isPinned);
  const columns = width >= 1120 ? 4 : width >= 820 ? 3 : width >= 560 ? 2 : 1;
  const cardWidth = columns === 1 ? '100%' : `${100 / columns - 1.5}%`;

  async function handleTogglePin(note: DecryptedNote) {
    setBusyNoteId(note.id);
    try {
      const updated = { ...note, isPinned: !note.isPinned };
      await upsertLocalNote(user!.id, {
        ...updated,
        localId: updated.id,
        syncStatus: 'pending',
      } as LocalNote);
      await enqueueOperation(user!.id, {
        type: 'update',
        noteId: note.id,
        payload: { isPinned: updated.isPinned },
      });
      setNotes((current) => current.map((item) => (item.id === note.id ? updated : item)));
    } catch (actionError: unknown) {
      setError(getAuthErrorMessage(actionError, 'Could not update the pin.'));
    } finally {
      setBusyNoteId(null);
    }
  }

  async function handleToggleArchive(note: DecryptedNote) {
    setBusyNoteId(note.id);
    try {
      await upsertLocalNote(user!.id, {
        ...note,
        localId: note.id,
        isArchived: !note.isArchived,
        syncStatus: 'pending',
      } as LocalNote);
      await enqueueOperation(user!.id, {
        type: 'update',
        noteId: note.id,
        payload: { isArchived: !note.isArchived },
      });
      setNotes((current) => current.filter((item) => item.id !== note.id));
    } catch (actionError: unknown) {
      setError(getAuthErrorMessage(actionError, 'Could not update the archive.'));
    } finally {
      setBusyNoteId(null);
    }
  }

  async function handleColorChange(note: DecryptedNote, color: string) {
    setBusyNoteId(note.id);
    try {
      await notesApi.update(note.id, { color });
      setNotes((current) =>
        current.map((item) => (item.id === note.id ? { ...item, color } : item)),
      );
    } catch (actionError: unknown) {
      setError(getAuthErrorMessage(actionError, 'Could not update the note color.'));
    } finally {
      setBusyNoteId(null);
    }
  }

  async function handleExport() {
    try {
      const exportRecords = notes.map((note) => ({
        id: note.id,
        encryptedContent: note.encryptedContent,
        encryptedTitle: note.encryptedTitle,
        iv: note.iv,
        ivTitle: note.ivTitle,
        ivContent: note.ivContent,
        color: note.color,
        isPinned: note.isPinned,
        isArchived: note.isArchived,
        scheduledDelete: note.scheduledDelete,
        shareId: note.shareId,
        createdAt: note.createdAt,
        updatedAt: note.updatedAt,
      }));
      await Clipboard.setStringAsync(JSON.stringify(exportRecords, null, 2));
      setError('Encrypted notes copied to the clipboard. Keep this export private.');
    } catch {
      setError('Could not export notes to the clipboard.');
    }
  }

  async function handleImport() {
    if (!user) {
      return;
    }
    try {
      const raw = await Clipboard.getStringAsync();
      const imported = JSON.parse(raw) as unknown;
      if (!Array.isArray(imported)) {
        throw new Error('The clipboard does not contain a note export.');
      }
      let importedCount = 0;
      for (const value of imported) {
        if (typeof value !== 'object' || value === null) {
          continue;
        }
        const record = value as Partial<DecryptedNote>;
        if (
          typeof record.encryptedTitle !== 'string' ||
          typeof record.encryptedContent !== 'string' ||
          typeof record.ivTitle !== 'string' ||
          typeof record.ivContent !== 'string'
        ) {
          continue;
        }
        const noteId = `local-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        const now = new Date().toISOString();
        const localNote: LocalNote = {
          id: noteId,
          localId: noteId,
          encryptedTitle: record.encryptedTitle,
          encryptedContent: record.encryptedContent,
          iv: record.iv ?? record.ivContent,
          ivTitle: record.ivTitle,
          ivContent: record.ivContent,
          color: record.color ?? '#ffffff',
          isPinned: record.isPinned ?? false,
          isArchived: record.isArchived ?? false,
          scheduledDelete: record.scheduledDelete ?? null,
          shareId: null,
          createdAt: now,
          updatedAt: now,
          syncStatus: 'pending',
        };
        await upsertLocalNote(user.id, localNote);
        await enqueueOperation(user.id, {
          type: 'create',
          noteId,
          payload: {
            encryptedTitle: localNote.encryptedTitle,
            encryptedContent: localNote.encryptedContent,
            ivTitle: localNote.ivTitle!,
            ivContent: localNote.ivContent!,
            color: localNote.color,
            scheduledDelete: localNote.scheduledDelete ?? undefined,
          },
        });
        importedCount += 1;
      }
      if (importedCount === 0) {
        throw new Error('No valid encrypted notes were found.');
      }
      setError(`Imported ${importedCount} note(s). They will sync with the server.`);
      void loadNotes();
    } catch (importError: unknown) {
      setError(getAuthErrorMessage(importError, 'Could not import notes from the clipboard.'));
    }
  }

  async function handleDelete() {
    if (!pendingDelete) {
      return;
    }
    const note = pendingDelete;
    setPendingDelete(null);
    setBusyNoteId(note.id);
    try {
      await removeLocalNote(user!.id, note.id);
      await enqueueOperation(user!.id, { type: 'delete', noteId: note.id });
      setNotes((current) => current.filter((item) => item.id !== note.id));
    } catch (deleteError: unknown) {
      setError(getAuthErrorMessage(deleteError, 'Could not delete the note.'));
    } finally {
      setBusyNoteId(null);
    }
  }

  function openNewNote() {
    setError(null);
    setIsCreating(true);
  }

  function closeEditor() {
    setSelectedNote(null);
    setIsCreating(false);
  }

  return (
    <SafeAreaView edges={['bottom']} style={[styles.page, { backgroundColor: colors.background }]}>
      <NoteHeader
        archived={archived}
        onError={setError}
        onExport={() => void handleExport()}
        onImport={() => void handleImport()}
      />
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <View style={[styles.content, { maxWidth: 1180 }]}>
          <View style={styles.pageTitleRow}>
            <View>
              <Text style={[styles.pageTitle, { color: colors.text }]}>
                {archived ? 'Archived notes' : 'Your notes'}
              </Text>
              <Text style={[styles.pageSubtitle, { color: colors.muted }]}>
                {archived
                  ? 'Notes you have moved out of your main list.'
                  : 'Private, encrypted notes that only you can read.'}
              </Text>
            </View>
            {!archived && (
              <Pressable
                accessibilityRole="button"
                onPress={openNewNote}
                style={[styles.createButton, { backgroundColor: colors.primary }]}>
                <Text style={styles.createButtonText}>+ New note</Text>
              </Pressable>
            )}
          </View>

          <View style={styles.searchRow}>
            <TextInput
              accessibilityLabel="Search notes"
              onChangeText={setSearch}
              placeholder="Search notes..."
              placeholderTextColor={colors.muted}
              selectionColor={colors.primary}
              style={[
                styles.searchInput,
                { backgroundColor: colors.card, borderColor: colors.border, color: colors.text },
              ]}
              value={search}
            />
            <Pressable
              accessibilityRole="button"
              disabled={isRefreshing}
              onPress={() => void loadNotes()}
              style={[styles.refreshButton, { borderColor: colors.border }]}>
              {isRefreshing ? (
                <ActivityIndicator color={colors.primary} size="small" />
              ) : (
                <Text style={{ color: colors.text }}>Refresh</Text>
              )}
            </Pressable>
          </View>

          {error && (
            <View style={[styles.errorBox, { backgroundColor: colors.card, borderColor: colors.error }]}>
              <Text style={[styles.errorText, { color: colors.error }]}>{error}</Text>
              <Pressable accessibilityRole="button" onPress={() => void loadNotes()}>
                <Text style={[styles.retryText, { color: colors.primary }]}>Try again</Text>
              </Pressable>
            </View>
          )}

          {isLoading ? (
            <View style={styles.loading}>
              <ActivityIndicator color={colors.primary} size="large" />
              <Text style={[styles.emptyTitle, { color: colors.muted }]}>Loading notes...</Text>
            </View>
          ) : filteredNotes.length === 0 ? (
            <View style={[styles.empty, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.emptyMark, { color: colors.primary }]}>N</Text>
              <Text style={[styles.emptyTitle, { color: colors.text }]}>
                {search
                  ? 'No matching notes'
                  : archived
                    ? 'Nothing in your archive'
                    : 'No notes yet'}
              </Text>
              <Text style={[styles.emptyDescription, { color: colors.muted }]}>
                {search
                  ? 'Try another search.'
                  : archived
                    ? 'Archived notes will appear here.'
                    : 'Create your first secure note.'}
              </Text>
              {!archived && !search && (
                <Pressable
                  accessibilityRole="button"
                  onPress={openNewNote}
                  style={[styles.createButton, { backgroundColor: colors.primary }]}>
                  <Text style={styles.createButtonText}>Create a note</Text>
                </Pressable>
              )}
            </View>
          ) : (
            <>
              {pinnedNotes.length > 0 && (
                <NoteSection
                  title="Pinned"
                  notes={pinnedNotes}
                  columns={columns}
                  cardWidth={cardWidth}
                  archived={false}
                  busyNoteId={busyNoteId}
                  onOpen={setSelectedNote}
                  onTogglePin={(note) => void handleTogglePin(note)}
                  onToggleArchive={(note) => void handleToggleArchive(note)}
                  onDelete={setPendingDelete}
                  onColorChange={(note, color) => void handleColorChange(note, color)}
                />
              )}
              {otherNotes.length > 0 && (
                <NoteSection
                  title={archived ? undefined : pinnedNotes.length > 0 ? 'Other notes' : undefined}
                  notes={otherNotes}
                  columns={columns}
                  cardWidth={cardWidth}
                  archived={archived}
                  busyNoteId={busyNoteId}
                  onOpen={setSelectedNote}
                  onTogglePin={(note) => void handleTogglePin(note)}
                  onToggleArchive={(note) => void handleToggleArchive(note)}
                  onDelete={setPendingDelete}
                  onColorChange={(note, color) => void handleColorChange(note, color)}
                />
              )}
            </>
          )}
        </View>
      </ScrollView>

      {(selectedNote || isCreating) && (
        <NoteEditor
          isNew={isCreating}
          note={selectedNote}
          onClose={closeEditor}
          onSaved={() => void loadNotes()}
        />
      )}

      <ConfirmDialog
        message="This action cannot be undone."
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void handleDelete()}
        title="Delete this note?"
        visible={pendingDelete !== null}
      />
    </SafeAreaView>
  );
}

function NoteSection({
  title,
  notes,
  columns,
  cardWidth,
  archived,
  busyNoteId,
  onOpen,
  onTogglePin,
  onToggleArchive,
  onDelete,
  onColorChange,
}: {
  title?: string;
  notes: DecryptedNote[];
  columns: number;
  cardWidth: string;
  archived: boolean;
  busyNoteId: string | null;
  onOpen: (note: DecryptedNote) => void;
  onTogglePin: (note: DecryptedNote) => void;
  onToggleArchive: (note: DecryptedNote) => void;
  onDelete: (note: DecryptedNote) => void;
  onColorChange: (note: DecryptedNote, color: string) => void;
}) {
  const { colors } = useAppTheme();

  return (
    <View style={styles.section}>
      {title && <Text style={[styles.sectionTitle, { color: colors.muted }]}>{title}</Text>}
      <View style={[styles.noteGrid, columns === 1 && styles.singleColumn]}>
        {notes.map((note) => (
          <View key={note.id} style={{ width: cardWidth }}>
            {busyNoteId === note.id && (
              <View style={styles.cardBusy}>
                <ActivityIndicator color={colors.primary} />
              </View>
            )}
            <NoteCard
              archived={archived}
              note={note}
              onColorChange={(color) => onColorChange(note, color)}
              onDelete={() => onDelete(note)}
              onOpen={() => onOpen(note)}
              onToggleArchive={() => onToggleArchive(note)}
              onTogglePin={() => onTogglePin(note)}
            />
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 18,
    paddingTop: 26,
    paddingBottom: 44,
  },
  content: {
    width: '100%',
    alignSelf: 'center',
    gap: 20,
  },
  pageTitleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
  },
  pageTitle: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
  },
  pageSubtitle: {
    fontSize: 14,
    lineHeight: 20,
    marginTop: 4,
  },
  createButton: {
    minHeight: 44,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  createButtonText: {
    color: '#ffffff',
    fontWeight: '700',
  },
  searchRow: {
    flexDirection: 'row',
    gap: 9,
  },
  searchInput: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 13,
    fontSize: 15,
  },
  refreshButton: {
    minHeight: 44,
    minWidth: 78,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 10,
  },
  section: {
    gap: 10,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  noteGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  singleColumn: {
    flexDirection: 'column',
  },
  cardBusy: {
    position: 'absolute',
    zIndex: 2,
    right: 8,
    top: 8,
  },
  loading: {
    minHeight: 250,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  empty: {
    minHeight: 300,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 16,
    padding: 28,
    gap: 10,
  },
  emptyMark: {
    fontSize: 36,
    fontWeight: '700',
  },
  emptyTitle: {
    fontSize: 19,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptyDescription: {
    fontSize: 14,
    textAlign: 'center',
  },
  errorBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
  },
  retryText: {
    fontWeight: '700',
  },
});
