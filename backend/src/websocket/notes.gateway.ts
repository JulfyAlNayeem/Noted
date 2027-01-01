import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { Logger } from '@nestjs/common';

const corsOrigins = (
  process.env.CORS_ORIGINS ??
  'http://localhost:5173,http://localhost:3000,http://localhost:8081'
)
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

interface AuthenticatedSocket extends Socket {
  userId?: string;
}

@WebSocketGateway({
  cors: {
    origin: corsOrigins,
    credentials: true,
  },
})
export class NotesGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(NotesGateway.name);
  private userSockets: Map<string, Set<string>> = new Map();

  constructor(private jwtService: JwtService) {}

  async handleConnection(client: AuthenticatedSocket) {
    try {
      const token = client.handshake.auth.token || 
                    client.handshake.headers.authorization?.split(' ')[1];

      if (!token) {
        client.disconnect();
        return;
      }

      const payload = this.jwtService.verify(token);
      const userId = typeof payload.sub === 'string' ? payload.sub : String(payload.sub ?? '');
      if (!userId) {
        client.disconnect();
        return;
      }
      client.userId = userId;

      // Track user's sockets
      if (!this.userSockets.has(userId)) {
        this.userSockets.set(userId, new Set());
      }
      this.userSockets.get(userId)!.add(client.id);

      // Join user's room
      client.join(`user:${userId}`);

      this.logger.log(`Client connected: ${client.id} (User: ${userId})`);
    } catch (error) {
      this.logger.error('Connection error:', error);
      client.disconnect();
    }
  }

  handleDisconnect(client: AuthenticatedSocket) {
    if (client.userId) {
      const userSocketSet = this.userSockets.get(client.userId);
      if (userSocketSet) {
        userSocketSet.delete(client.id);
        if (userSocketSet.size === 0) {
          this.userSockets.delete(client.userId);
        }
      }
    }
    this.logger.log(`Client disconnected: ${client.id}`);
  }

  @SubscribeMessage('join-note')
  handleJoinNote(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { noteId: string },
  ) {
    client.join(`note:${data.noteId}`);
    this.logger.log(`Client ${client.id} joined note: ${data.noteId}`);
    return { success: true };
  }

  @SubscribeMessage('leave-note')
  handleLeaveNote(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { noteId: string },
  ) {
    client.leave(`note:${data.noteId}`);
    this.logger.log(`Client ${client.id} left note: ${data.noteId}`);
    return { success: true };
  }

  @SubscribeMessage('note-update')
  handleNoteUpdate(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { noteId: string; encryptedContent: string; encryptedTitle: string; iv?: string; ivTitle?: string; ivContent?: string },
  ) {
    // Broadcast to all other clients viewing this note
    client.to(`note:${data.noteId}`).emit('note-updated', {
      noteId: data.noteId,
      encryptedContent: data.encryptedContent,
      encryptedTitle: data.encryptedTitle,
      // include per-field IVs when present, fallback to legacy iv
      iv: data.iv,
      ivTitle: data.ivTitle ?? data.iv,
      ivContent: data.ivContent ?? data.iv,
      updatedBy: client.userId ?? null,
    });
    return { success: true };
  }

  // Server-side methods to notify clients
  notifyNoteCreated(userId: string, note: any) {
    this.server.to(`user:${userId}`).emit('note-created', note);
  }

  notifyNoteDeleted(userId: string, noteId: string) {
    this.server.to(`user:${userId}`).emit('note-deleted', { noteId });
    this.server.to(`note:${noteId}`).emit('note-deleted', { noteId });
  }

  notifyNoteShared(userId: string, noteId: string, shareId: string) {
    this.server.to(`user:${userId}`).emit('note-shared', { noteId, shareId });
  }
}
