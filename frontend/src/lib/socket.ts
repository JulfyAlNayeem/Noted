import { io, type Socket } from 'socket.io-client';

import { API_BASE_URL } from '@/lib/api';

const SOCKET_URL =
  process.env.EXPO_PUBLIC_SOCKET_URL || API_BASE_URL.replace(/\/api\/?$/, '');

let socket: Socket | null = null;
let socketToken: string | null = null;

export function connectSocket(token: string): Socket {
  if (socket?.connected && socketToken === token) {
    return socket;
  }

  socket?.disconnect();
  socket = io(SOCKET_URL, {
    auth: { token },
    transports: ['websocket'],
  });
  socketToken = token;

  socket.on('connect_error', (error) => {
    console.error('Realtime connection failed:', error.message);
  });

  return socket;
}

export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
  socketToken = null;
}

export function joinNote(noteId: string) {
  socket?.emit('join-note', { noteId });
}

export function leaveNote(noteId: string) {
  socket?.emit('leave-note', { noteId });
}

export function emitNoteUpdate(data: {
  noteId: string;
  encryptedContent: string;
  encryptedTitle: string;
  ivTitle: string;
  ivContent: string;
}) {
  socket?.emit('note-update', data);
}
