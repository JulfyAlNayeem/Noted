import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ConfirmDialog } from '@/components/confirm-dialog';
import type { DecryptedNote } from '@/components/notes/note-types';
import { NOTE_COLORS } from '@/constants/note-colors';
import { getAuthErrorMessage, shareApi } from '@/lib/api';
import { encrypt, generateShareKey, hashKey, importShareKey } from '@/lib/encryption';
import {
  enqueueOperation,
  flushOutbox,
  upsertLocalNote,
  removeLocalNote,
  type LocalNote,
} from '@/lib/offline-notes';
import { joinNote, leaveNote } from '@/lib/socket';
import { useAuth } from '@/providers/auth-provider';
import { useAppTheme } from '@/providers/theme-provider';

interface NoteEditorProps {
  note: DecryptedNote | null;
  isNew?: boolean;
  onClose: () => void;
  onSaved: () => void;
}

interface ShareResult {
  link: string;
  key: string;
}

const deletionOptions = [
  { label: '1 hour', milliseconds: 60 * 60 * 1000 },
  { label: '1 day', milliseconds: 24 * 60 * 60 * 1000 },
  { label: '7 days', milliseconds: 7 * 24 * 60 * 60 * 1000 },
  { label: '30 days', milliseconds: 30 * 24 * 60 * 60 * 1000 },
];

function getShareLink(shareId: string): string {
  if (Platform.OS === 'web') {
    const origin = process.env.EXPO_PUBLIC_WEB_URL?.replace(/\/$/, '') ?? window.location.origin;
    return `${origin}/shared/${shareId}`;
  }

  const origin = process.env.EXPO_PUBLIC_WEB_URL?.replace(/\/$/, '');
  return origin ? `${origin}/shared/${shareId}` : `frontend://shared/${shareId}`;
}

function formatSchedule(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Invalid date' : date.toLocaleString();
}

export function NoteEditor({ note, isNew = false, onClose, onSaved }: NoteEditorProps) {
  const { encryptionKey, user } = useAuth();
  const { colors, theme } = useAppTheme();
  const [title, setTitle] = useState(note?.title ?? '');
  const [content, setContent] = useState(note?.content ?? '');
  const [color, setColor] = useState(note?.color ?? NOTE_COLORS[0].value);
  const [scheduledDelete, setScheduledDelete] = useState<string | null>(
    note?.scheduledDelete ?? null,
  );
  const [isPinned, setIsPinned] = useState(note?.isPinned ?? false);
  const [isArchived, setIsArchived] = useState(note?.isArchived ?? false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showColors, setShowColors] = useState(false);
  const [shareResult, setShareResult] = useState<ShareResult | null>(null);
  const [deleteOnView, setDeleteOnView] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);
  const [copied, setCopied] = useState<'link' | 'key' | null>(null);
  const [localNoteId, setLocalNoteId] = useState(note?.id ?? '');
  const initialDraft = useRef('');
  const createQueued = useRef(false);

  const persistDraft = async () => {
    if (!encryptionKey || !user || (!title.trim() && !content.trim())) {
      return;
    }

    const noteId =
      localNoteId ||
      `local-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    if (!localNoteId) {
      setLocalNoteId(noteId);
    }

    const { ciphertext: encryptedTitle, iv: ivTitle } = await encrypt(title, encryptionKey);
    const { ciphertext: encryptedContent, iv: ivContent } = await encrypt(content, encryptionKey);
    const now = new Date().toISOString();
    const localNote: LocalNote = {
      id: noteId,
      localId: noteId,
      encryptedTitle,
      encryptedContent,
      iv: ivContent,
      ivTitle,
      ivContent,
      color,
      isPinned,
      isArchived,
      scheduledDelete,
      shareId: note?.shareId ?? null,
      createdAt: note?.createdAt ?? now,
      updatedAt: now,
      syncStatus: 'pending',
    };
    await upsertLocalNote(user.id, localNote);

    const payload = {
      encryptedTitle,
      encryptedContent,
      ivTitle,
      ivContent,
      color,
      scheduledDelete: scheduledDelete ?? undefined,
    };
    if (isNew && !createQueued.current) {
      await enqueueOperation(user.id, { type: 'create', noteId, payload });
      createQueued.current = true;
    } else if (!isNew) {
      await enqueueOperation(user.id, { type: 'update', noteId, payload });
    }
  };

  useEffect(() => {
    const initial = JSON.stringify({ title, content, color, scheduledDelete });
    initialDraft.current = initial;
  }, []);

  useEffect(() => {
    const draft = JSON.stringify({ title, content, color, scheduledDelete });
    if (draft === initialDraft.current) {
      return;
    }
    const timer = setTimeout(() => {
      void persistDraft().catch((saveError: unknown) => {
        setError(getAuthErrorMessage(saveError, 'Could not save this draft locally.'));
      });
    }, 700);
    return () => clearTimeout(timer);
  }, [title, content, color, scheduledDelete]);

  useEffect(() => {
    if (note?.id) {
      joinNote(note.id);
      return () => leaveNote(note.id);
    }
  }, [note?.id]);

  async function handleSave() {
    if (!encryptionKey) {
      setError('Unlock your notes before saving.');
      return;
    }
    if (isNew && !title.trim() && !content.trim()) {
      setError('Add a title or note content before saving.');
      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      await persistDraft();
      if (user) {
        await flushOutbox(user.id);
      }
      onSaved();
      onClose();
    } catch (saveError: unknown) {
      setError(getAuthErrorMessage(saveError, 'Could not save your note. Please try again.'));
    } finally {
      setIsSaving(false);
    }
  }

  async function handleTogglePin() {
    if (!note) {
      return;
    }
    setError(null);
    try {
      const nextPinned = !isPinned;
      setIsPinned(nextPinned);
      if (user) {
        await enqueueOperation(user.id, {
          type: 'update',
          noteId: note.id,
          payload: { isPinned: nextPinned },
        });
      }
      onSaved();
    } catch (actionError: unknown) {
      setError(getAuthErrorMessage(actionError, 'Could not update the pin.'));
    }
  }

  async function handleToggleArchive() {
    if (!note) {
      return;
    }
    setError(null);
    try {
      const nextArchived = !isArchived;
      setIsArchived(nextArchived);
      if (user) {
        await enqueueOperation(user.id, {
          type: 'update',
          noteId: note.id,
          payload: { isArchived: nextArchived },
        });
      }
      onSaved();
      onClose();
    } catch (actionError: unknown) {
      setError(getAuthErrorMessage(actionError, 'Could not update the archive.'));
    }
  }

  async function handleDelete() {
    if (!note) {
      return;
    }
    setDeleteConfirmOpen(false);
    setError(null);
    try {
      if (user) {
        await removeLocalNote(user.id, note.id);
        await enqueueOperation(user.id, { type: 'delete', noteId: note.id });
      }
      onSaved();
      onClose();
    } catch (actionError: unknown) {
      setError(getAuthErrorMessage(actionError, 'Could not delete the note.'));
    }
  }

  async function handleShare() {
    if (!note || !encryptionKey) {
      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      const shareKey = await generateShareKey();
      const shareKeyObject = await importShareKey(shareKey);
      const { ciphertext: sharedEncryptedTitle, iv: shareIvTitle } = await encrypt(
        title,
        shareKeyObject,
      );
      const { ciphertext: sharedEncryptedContent, iv: shareIvContent } = await encrypt(
        content,
        shareKeyObject,
      );
      const { ciphertext: encryptedShareKey } = await encrypt(shareKey, encryptionKey);
      const shareKeyVerifier = await hashKey(shareKey);
      const result = await shareApi.createShareLink(note.id, {
        encryptedShareKey,
        shareKeyVerifier,
        sharedEncryptedTitle,
        sharedEncryptedContent,
        shareIvTitle,
        shareIvContent,
        deleteOnView,
      });

      setShareResult({ link: getShareLink(result.shareId), key: shareKey });
      onSaved();
    } catch (shareError: unknown) {
      setError(getAuthErrorMessage(shareError, 'Could not create a share link.'));
    } finally {
      setIsSaving(false);
    }
  }

  async function handleCopy(value: string, type: 'link' | 'key') {
    try {
      await Clipboard.setStringAsync(value, {
        android: type === 'key' ? { isSensitive: true } : undefined,
      });
      setCopied(type);
      setTimeout(() => setCopied(null), 1800);
    } catch (copyError: unknown) {
      setError(getAuthErrorMessage(copyError, `Could not copy the share ${type}.`));
    }
  }

  function closeEditor() {
    if (isSaving) {
      return;
    }
    const changed =
      title !== (note?.title ?? '') ||
      content !== (note?.content ?? '') ||
      color !== (note?.color ?? NOTE_COLORS[0].value) ||
      scheduledDelete !== (note?.scheduledDelete ?? null);
    if (isNew && (title.trim() || content.trim())) {
      setDiscardConfirmOpen(true);
    } else if (changed) {
      setDiscardConfirmOpen(true);
    } else {
      onClose();
    }
  }

  return (
    <>
      <Modal
        animationType="slide"
        onRequestClose={closeEditor}
        transparent
        visible>
        <View style={styles.overlay}>
          <SafeAreaView
            style={[
              styles.editor,
              { backgroundColor: colors.card, borderColor: colors.border, maxHeight: '94%' },
            ]}>
            <KeyboardAvoidingView
              behavior={Platform.OS === 'ios' ? 'padding' : undefined}
              style={styles.flex}>
              <View style={[styles.editorHeader, { borderBottomColor: colors.border }]}>
                <Text style={[styles.heading, { color: colors.text }]}>
                  {isNew ? 'New note' : 'Edit note'}
                </Text>
                <Pressable accessibilityRole="button" onPress={closeEditor}>
                  <Text style={[styles.headerAction, { color: colors.muted }]}>Close</Text>
                </Pressable>
              </View>

              <ScrollView
                contentContainerStyle={styles.editorContent}
                keyboardShouldPersistTaps="handled">
                <TextInput
                  accessibilityLabel="Note title"
                  onChangeText={setTitle}
                  placeholder="Title"
                  placeholderTextColor={colors.muted}
                  selectionColor={colors.primary}
                  style={[styles.titleInput, { color: colors.text, borderColor: colors.border }]}
                  value={title}
                />
                <TextInput
                  accessibilityLabel="Note content"
                  multiline
                  onChangeText={setContent}
                  placeholder="Take a note..."
                  placeholderTextColor={colors.muted}
                  selectionColor={colors.primary}
                  style={[
                    styles.contentInput,
                    { color: colors.text, borderColor: colors.border },
                  ]}
                  textAlignVertical="top"
                  value={content}
                />

                <View style={styles.settingRow}>
                  <Text style={[styles.settingTitle, { color: colors.text }]}>Note color</Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setShowColors((value) => !value)}>
                    <Text style={{ color: colors.primary }}>{showColors ? 'Done' : 'Choose'}</Text>
                  </Pressable>
                </View>
                {showColors && (
                  <View style={styles.colorOptions}>
                    {NOTE_COLORS.map((option) => {
                      const selectedColor = theme === 'light' ? option.value : option.darkValue;
                      return (
                        <Pressable
                          accessibilityLabel={`${option.name} note color`}
                          accessibilityRole="button"
                          key={option.value}
                          onPress={() => setColor(option.value)}
                          style={[
                            styles.colorOption,
                            { backgroundColor: selectedColor },
                            color === option.value && {
                              borderColor: colors.primary,
                              borderWidth: 3,
                            },
                          ]}
                        />
                      );
                    })}
                  </View>
                )}

                <View style={[styles.scheduleSection, { borderTopColor: colors.border }]}>
                  <Text style={[styles.settingTitle, { color: colors.text }]}>
                    Scheduled deletion
                  </Text>
                  {scheduledDelete ? (
                    <View style={styles.scheduleValue}>
                      <Text style={[styles.scheduleText, { color: colors.muted }]}>
                        {formatSchedule(scheduledDelete)}
                      </Text>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => setScheduledDelete(null)}>
                        <Text style={{ color: colors.error }}>Clear</Text>
                      </Pressable>
                    </View>
                  ) : (
                    <Text style={[styles.scheduleText, { color: colors.muted }]}>
                      Choose a deletion time
                    </Text>
                  )}
                  <View style={styles.scheduleOptions}>
                    {deletionOptions.map((option) => (
                      <Pressable
                        key={option.label}
                        onPress={() =>
                          setScheduledDelete(new Date(Date.now() + option.milliseconds).toISOString())
                        }
                        style={[
                          styles.scheduleOption,
                          { borderColor: colors.border, backgroundColor: colors.input },
                        ]}>
                        <Text style={[styles.scheduleOptionText, { color: colors.text }]}>
                          {option.label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>

                {!isNew && (
                  <View style={styles.selfDestructRow}>
                    <View style={styles.selfDestructText}>
                      <Text style={[styles.settingTitle, { color: colors.text }]}>
                        Self-destruct on share
                      </Text>
                      <Text style={[styles.scheduleText, { color: colors.muted }]}>
                        Remove the note after it is viewed again.
                      </Text>
                    </View>
                    <Switch
                      onValueChange={setDeleteOnView}
                      thumbColor={deleteOnView ? colors.primary : undefined}
                      trackColor={{ false: colors.border, true: colors.primaryLight }}
                      value={deleteOnView}
                    />
                  </View>
                )}

                {error && (
                  <Text accessibilityRole="alert" style={[styles.error, { color: colors.error }]}>
                    {error}
                  </Text>
                )}

                <View style={styles.actions}>
                  {!isNew && note && (
                    <>
                      <ActionButton
                        label={isPinned ? 'Unpin' : 'Pin'}
                        color={colors.text}
                        onPress={handleTogglePin}
                      />
                      <ActionButton
                        label={isArchived ? 'Restore' : 'Archive'}
                        color={colors.text}
                        onPress={handleToggleArchive}
                      />
                      <ActionButton
                        label="Share"
                        color={colors.primary}
                        disabled={isSaving}
                        onPress={handleShare}
                      />
                      <ActionButton
                        label="Delete"
                        color={colors.error}
                        onPress={() => setDeleteConfirmOpen(true)}
                      />
                    </>
                  )}
                  {isSaving && <ActivityIndicator color={colors.primary} />}
                  <Pressable
                    accessibilityRole="button"
                    disabled={isSaving}
                    onPress={handleSave}
                    style={[
                      styles.saveButton,
                      { backgroundColor: colors.primary },
                      isSaving && styles.disabled,
                    ]}>
                    <Text style={styles.saveButtonText}>
                      {isSaving ? 'Saving...' : isNew ? 'Save note' : 'Save changes'}
                    </Text>
                  </Pressable>
                </View>
              </ScrollView>
            </KeyboardAvoidingView>
          </SafeAreaView>
        </View>
      </Modal>

      <ConfirmDialog
        message="This action cannot be undone."
        onCancel={() => setDeleteConfirmOpen(false)}
        onConfirm={() => void handleDelete()}
        title="Delete this note?"
        visible={deleteConfirmOpen}
      />

      <ConfirmDialog
        confirmLabel="Discard"
        message="Your unsaved changes will be lost."
        onCancel={() => setDiscardConfirmOpen(false)}
        onConfirm={() => {
          setDiscardConfirmOpen(false);
          onClose();
        }}
        title="Discard changes?"
        visible={discardConfirmOpen}
      />

      <Modal
        animationType="fade"
        onRequestClose={() => setShareResult(null)}
        transparent
        visible={shareResult !== null}>
        <View style={styles.overlay}>
          <View style={[styles.shareDialog, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.heading, { color: colors.text }]}>Share note</Text>
            <Text style={[styles.shareWarning, { color: colors.muted }]}>
              Send the link and encryption key separately. Anyone with both can read this note.
            </Text>
            <ShareValue
              label="Share link"
              value={shareResult?.link ?? ''}
              copied={copied === 'link'}
              onCopy={() => shareResult && void handleCopy(shareResult.link, 'link')}
              colors={colors}
            />
            <ShareValue
              label="Encryption key"
              value={shareResult?.key ?? ''}
              copied={copied === 'key'}
              onCopy={() => shareResult && void handleCopy(shareResult.key, 'key')}
              colors={colors}
              sensitive
            />
            <Pressable
              accessibilityRole="button"
              onPress={() => setShareResult(null)}
              style={[styles.saveButton, { backgroundColor: colors.primary }]}>
              <Text style={styles.saveButtonText}>Done</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

function ActionButton({
  label,
  color,
  disabled,
  onPress,
}: {
  label: string;
  color: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[styles.actionButton, disabled && styles.disabled]}>
      <Text style={[styles.actionText, { color }]}>{label}</Text>
    </Pressable>
  );
}

function ShareValue({
  label,
  value,
  copied,
  onCopy,
  colors,
  sensitive = false,
}: {
  label: string;
  value: string;
  copied: boolean;
  onCopy: () => void;
  colors: ReturnType<typeof useAppTheme>['colors'];
  sensitive?: boolean;
}) {
  return (
    <View style={styles.shareValueContainer}>
      <Text style={[styles.settingTitle, { color: colors.text }]}>{label}</Text>
      <View style={styles.shareValueRow}>
        <TextInput
          editable={false}
          secureTextEntry={sensitive}
          selectTextOnFocus
          style={[
            styles.shareInput,
            { color: colors.text, backgroundColor: colors.input, borderColor: colors.border },
          ]}
          value={value}
        />
        <Pressable
          accessibilityRole="button"
          onPress={onCopy}
          style={[styles.copyButton, { borderColor: colors.border }]}>
          <Text style={{ color: colors.primary }}>{copied ? 'Copied' : 'Copy'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
    padding: 14,
  },
  editor: {
    width: '100%',
    maxWidth: 760,
    borderWidth: 1,
    borderRadius: 16,
    overflow: 'hidden',
  },
  editorHeader: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  heading: {
    fontSize: 20,
    fontWeight: '700',
  },
  headerAction: {
    fontSize: 14,
    fontWeight: '600',
  },
  editorContent: {
    padding: 18,
    gap: 14,
  },
  titleInput: {
    minHeight: 48,
    borderBottomWidth: 1,
    fontSize: 20,
    fontWeight: '700',
    paddingVertical: 8,
  },
  contentInput: {
    minHeight: 220,
    borderWidth: 1,
    borderRadius: 10,
    fontSize: 16,
    lineHeight: 23,
    padding: 13,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  settingTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  colorOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  colorOption: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.25)',
  },
  scheduleSection: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 14,
    gap: 10,
  },
  scheduleValue: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  scheduleText: {
    fontSize: 13,
  },
  scheduleOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  scheduleOption: {
    minHeight: 34,
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 11,
  },
  scheduleOptionText: {
    fontSize: 12,
  },
  selfDestructRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 4,
  },
  selfDestructText: {
    flex: 1,
    gap: 4,
  },
  error: {
    fontSize: 13,
    lineHeight: 19,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 8,
    paddingTop: 8,
  },
  actionButton: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 9,
  },
  actionText: {
    fontSize: 13,
    fontWeight: '600',
  },
  saveButton: {
    minHeight: 42,
    minWidth: 118,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 15,
  },
  saveButtonText: {
    color: '#ffffff',
    fontWeight: '700',
  },
  disabled: {
    opacity: 0.55,
  },
  shareDialog: {
    width: '100%',
    maxWidth: 520,
    borderWidth: 1,
    borderRadius: 16,
    padding: 20,
    gap: 15,
  },
  shareWarning: {
    fontSize: 13,
    lineHeight: 19,
  },
  shareValueContainer: {
    gap: 7,
  },
  shareValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  shareInput: {
    flex: 1,
    height: 42,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    fontSize: 12,
  },
  copyButton: {
    minHeight: 40,
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
  },
});
