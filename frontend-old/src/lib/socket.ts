import { io, Socket } from 'socket.io-client'

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:3001'

let socket: Socket | null = null

export function connectSocket(token: string): Socket {
  if (socket?.connected) {
    return socket
  }

  socket = io(SOCKET_URL, {
    auth: { token },
    transports: ['websocket'],
  })

  socket.on('connect', () => {
    console.log('🔌 Connected to WebSocket')
  })

  socket.on('disconnect', () => {
    console.log('🔌 Disconnected from WebSocket')
  })

  socket.on('connect_error', (error) => {
    console.error('WebSocket connection error:', error)
  })

  return socket
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect()
    socket = null
  }
}

export function getSocket(): Socket | null {
  return socket
}

export function joinNote(noteId: string) {
  socket?.emit('join-note', { noteId })
}

export function leaveNote(noteId: string) {
  socket?.emit('leave-note', { noteId })
}

export function emitNoteUpdate(data: {
  noteId: string
  encryptedContent: string
  encryptedTitle: string
  // Per-field IVs (preferred)
  ivTitle?: string
  ivContent?: string
  // Legacy single iv for backcompat
  iv?: string
}) {
  socket?.emit('note-update', data)
}
