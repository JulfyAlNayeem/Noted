import axios from 'axios';
import { Platform } from 'react-native';

export interface AuthUser {
  id: string;
  name: string;
  createdAt: string;
  encryptionKeySalt?: string | null;
}

export interface AuthSession {
  user: AuthUser;
  token: string;
}

export interface NoteRecord {
  id: string;
  encryptedContent: string;
  encryptedTitle: string;
  iv: string;
  ivTitle?: string | null;
  ivContent?: string | null;
  color: string;
  isPinned: boolean;
  isArchived: boolean;
  scheduledDelete: string | null;
  shareId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SharedNoteRecord {
  id: string;
  encryptedContent: string;
  encryptedTitle: string;
  iv: string;
  ivTitle?: string | null;
  ivContent?: string | null;
  color: string;
  updatedAt: string;
  deleteOnView: boolean;
  owner: { name: string };
}

export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL ||
  (Platform.OS === 'android' ? 'http://10.0.2.2:3001/api' : 'http://localhost:3001/api');

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
});

let accessToken: string | null = null;

api.interceptors.request.use((config) => {
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

export function setApiToken(token: string | null) {
  accessToken = token;
}

export const authApi = {
  async login(name: string, password: string): Promise<AuthSession> {
    const { data } = await api.post<AuthSession>('/auth/login', { name, password });
    return data;
  },

  async register(
    name: string,
    password: string,
    encryptionKeySalt: string,
  ): Promise<AuthSession> {
    const { data } = await api.post<AuthSession>('/auth/register', {
      name,
      password,
      encryptionKeySalt,
    });
    return data;
  },
};

export const notesApi = {
  async getAll(): Promise<NoteRecord[]> {
    const { data } = await api.get<NoteRecord[]>('/notes');
    return data;
  },

  async getArchived(): Promise<NoteRecord[]> {
    const { data } = await api.get<NoteRecord[]>('/notes/archived');
    return data;
  },

  async create(note: {
    encryptedContent: string;
    encryptedTitle: string;
    ivTitle: string;
    ivContent: string;
    color: string;
    scheduledDelete?: string;
  }): Promise<NoteRecord> {
    const { data } = await api.post<NoteRecord>('/notes', note);
    return data;
  },

  async update(
    id: string,
    note: {
      encryptedContent?: string;
      encryptedTitle?: string;
      ivTitle?: string;
      ivContent?: string;
      color?: string;
      isPinned?: boolean;
      isArchived?: boolean;
      scheduledDelete?: string | null;
    },
  ): Promise<NoteRecord> {
    const { data } = await api.put<NoteRecord>(`/notes/${id}`, note);
    return data;
  },

  async delete(id: string): Promise<void> {
    await api.delete(`/notes/${id}`);
  },

  async togglePin(id: string): Promise<NoteRecord> {
    const { data } = await api.patch<NoteRecord>(`/notes/${id}/pin`);
    return data;
  },

  async toggleArchive(id: string): Promise<NoteRecord> {
    const { data } = await api.patch<NoteRecord>(`/notes/${id}/archive`);
    return data;
  },
};

export const shareApi = {
  async createShareLink(
    noteId: string,
    details: {
      encryptedShareKey: string;
      shareKeyVerifier: string;
      sharedEncryptedTitle: string;
      sharedEncryptedContent: string;
      shareIvTitle: string;
      shareIvContent: string;
      deleteOnView: boolean;
    },
  ): Promise<{ shareId: string; shareLink: string }> {
    const { data } = await api.post<{ shareId: string; shareLink: string }>(
      `/share/notes/${noteId}`,
      details,
    );
    return data;
  },

  async getSharedNote(shareId: string): Promise<SharedNoteRecord> {
    const { data } = await api.get<SharedNoteRecord>(`/share/public/${shareId}`);
    return data;
  },

  async verifyShareKey(shareId: string, keyVerifier: string): Promise<{ valid: boolean }> {
    const { data } = await api.post<{ valid: boolean }>(
      `/share/public/${shareId}/verify`,
      { keyVerifier },
    );
    return data;
  },
};

export function getAuthErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError<{ message?: unknown }>(error)) {
    const message = error.response?.data?.message;
    if (typeof message === 'string') {
      return message;
    }
    if (Array.isArray(message)) {
      const details = message.filter((item): item is string => typeof item === 'string').join(', ');
      if (details) {
        return details;
      }
    }
    if (!error.response) {
      return 'Unable to reach the server. Check your API URL and connection.';
    }
  }

  return fallback;
}
