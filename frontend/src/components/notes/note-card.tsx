import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { NOTE_COLORS } from '@/constants/note-colors';
import type { DecryptedNote } from '@/components/notes/note-types';
import { useAppTheme } from '@/providers/theme-provider';

interface NoteCardProps {
  note: DecryptedNote;
  archived: boolean;
  onOpen: () => void;
  onTogglePin: () => void;
  onToggleArchive: () => void;
  onDelete: () => void;
  onColorChange: (color: string) => void;
}

function formatShortDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(date);
}

export function NoteCard({
  note,
  archived,
  onOpen,
  onTogglePin,
  onToggleArchive,
  onDelete,
  onColorChange,
}: NoteCardProps) {
  const { colors, theme } = useAppTheme();
  const [showColors, setShowColors] = useState(false);
  const noteColor = NOTE_COLORS.find(
    (option) => option.value === note.color || option.darkValue === note.color,
  );
  const backgroundColor =
    theme === 'light'
      ? noteColor?.value ?? NOTE_COLORS[0].value
      : noteColor?.darkValue ?? NOTE_COLORS[0].darkValue;

  return (
    <View
      style={[
        styles.card,
        { backgroundColor, borderColor: note.isPinned ? colors.primary : colors.border },
        note.isPinned && styles.pinned,
      ]}>
      <Pressable accessibilityRole="button" onPress={onOpen} style={styles.noteBody}>
        <View style={styles.titleRow}>
          <Text numberOfLines={2} style={[styles.title, { color: colors.text }]}>
            {note.title || 'Untitled'}
          </Text>
          {note.isPinned && <Text style={{ color: colors.primary }}>Pinned</Text>}
        </View>
        <Text numberOfLines={7} style={[styles.content, { color: colors.text }]}>
          {note.content || 'No content'}
        </Text>
        {note.decryptionError && (
          <Text style={[styles.decryptError, { color: colors.error }]}>
            Could not decrypt this note with the current key.
          </Text>
        )}
        {note.scheduledDelete && (
          <Text style={[styles.metadata, { color: colors.muted }]}>
            Deletes {formatShortDate(note.scheduledDelete)}
          </Text>
        )}
        {note.shareId && (
          <Text style={[styles.metadata, { color: colors.muted }]}>Shared by link</Text>
        )}
        <Text style={[styles.metadata, { color: colors.muted }]}>
          Updated {formatShortDate(note.updatedAt)}
        </Text>
      </Pressable>

      <View style={[styles.actions, { borderTopColor: colors.border }]}>
        {!archived && (
          <ActionButton
            label={note.isPinned ? 'Unpin' : 'Pin'}
            color={colors.text}
            onPress={onTogglePin}
          />
        )}
        <ActionButton
          label="Color"
          color={colors.text}
          onPress={() => setShowColors((visible) => !visible)}
        />
        <ActionButton
          label={archived ? 'Restore' : 'Archive'}
          color={colors.text}
          onPress={onToggleArchive}
        />
        <ActionButton label="Delete" color={colors.error} onPress={onDelete} />
      </View>

      {showColors && (
        <View style={[styles.colorPicker, { borderTopColor: colors.border }]}>
          {NOTE_COLORS.map((option) => {
            const value = theme === 'light' ? option.value : option.darkValue;
            return (
              <Pressable
                accessibilityLabel={`Set note color to ${option.name}`}
                accessibilityRole="button"
                key={option.name}
                onPress={() => {
                  onColorChange(option.value);
                  setShowColors(false);
                }}
                style={[
                  styles.swatch,
                  { backgroundColor: value },
                  note.color === option.value && { borderColor: colors.primary, borderWidth: 3 },
                ]}
              />
            );
          })}
        </View>
      )}
    </View>
  );
}

function ActionButton({
  label,
  color,
  onPress,
}: {
  label: string;
  color: string;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.actionButton}>
      <Text style={[styles.actionText, { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    minWidth: 250,
    borderWidth: 1,
    borderRadius: 14,
    overflow: 'hidden',
  },
  pinned: {
    borderWidth: 2,
  },
  noteBody: {
    padding: 16,
    minHeight: 168,
    gap: 9,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: {
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
  },
  content: {
    fontSize: 14,
    lineHeight: 20,
  },
  metadata: {
    fontSize: 11,
  },
  decryptError: {
    fontSize: 12,
    lineHeight: 17,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 8,
    paddingVertical: 5,
    gap: 2,
  },
  actionButton: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  actionText: {
    fontSize: 12,
    fontWeight: '600',
  },
  colorPicker: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 5,
    padding: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  swatch: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.2)',
  },
});
