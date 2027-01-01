import type { NoteRecord } from '@/lib/api';

export interface DecryptedNote extends NoteRecord {
  title: string;
  content: string;
  decryptionError?: boolean;
}
