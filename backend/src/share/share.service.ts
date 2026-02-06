import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateShareDto } from './dto/create-share.dto';
import { UpdateSharePermissionDto } from './dto/update-share-permission.dto';
import { customAlphabet } from 'nanoid';

// Generate URL-safe share IDs
const nanoid = customAlphabet('abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', 12);
import * as crypto from 'crypto';

@Injectable()
export class ShareService {
  private readonly logger = new Logger(ShareService.name);
  constructor(private prisma: PrismaService) {}

  async createShareLink(noteId: string, userId: string, dto: CreateShareDto) {
    const note = await this.prisma.note.findUnique({
      where: { id: noteId },
      include: { shareConfig: true },
    });

    if (!note) {
      throw new NotFoundException('Note not found');
    }

    if (note.ownerId !== userId) {
      throw new ForbiddenException('Only the owner can share this note');
    }

    // Generate unique share ID
    const shareId = nanoid(16);

    // Create key verification data
    const shareKeySalt = crypto.randomBytes(16).toString('hex');
    const shareKeyVerifier = this.hashShareKey(dto.shareKeyVerifier, shareKeySalt);

    // Update note with share ID and create share config
    const updatedNote = await this.prisma.note.update({
      where: { id: noteId },
      data: {
        shareId,
        shareConfig: {
          create: {
            encryptedShareKey: dto.encryptedShareKey,
            shareKeyVerifier,
            shareKeySalt,
            sharedEncryptedTitle: dto.sharedEncryptedTitle,
            sharedEncryptedContent: dto.sharedEncryptedContent,
            // Store per-field share IVs when provided, otherwise fallback to legacy shareIv or use shareIvTitle/shareIvContent
            shareIv: dto.shareIv ?? dto.shareIvTitle ?? '',
            shareIvTitle: dto.shareIvTitle ?? dto.shareIv,
            shareIvContent: dto.shareIvContent ?? dto.shareIv,
            deleteOnView: dto.deleteOnView || false,
            viewCount: 0,
          },
        },
      },
      include: { shareConfig: true },
    });

    // Log if delete-on-view is enabled for auditing
    if (updatedNote.shareConfig?.deleteOnView) {
      this.logger.log(`Share created for note ${noteId} with deleteOnView=true (shareId=${shareId})`);
    } else {
      this.logger.log(`Share created for note ${noteId} (shareId=${shareId})`);
    }

    return {
      shareId: updatedNote.shareId,
      shareLink: `/shared/${updatedNote.shareId}`,
    };
  }

  async getSharedNote(shareId: string) {
    const note = await this.prisma.note.findFirst({
      where: { shareId },
      include: {
        shareConfig: true,
        owner: {
          select: {
            name: true,
          },
        },
      },
    });

    if (!note) {
      throw new NotFoundException('Shared note not found');
    }

    if (!note.shareConfig) {
      throw new NotFoundException('Share configuration not found');
    }

    // Increment view count and get updated config
    const updatedConfig = await this.prisma.sharedNoteConfig.update({
      where: { id: note.shareConfig.id },
      data: { viewCount: { increment: 1 } },
    });

    // Check if should delete after view (delete on second view to allow user to read it first)
    // viewCount > 1 means this is at least the second request, so user has already seen the content
    if (updatedConfig.deleteOnView && updatedConfig.viewCount > 1) {
      // Log deletion and delete the note after this view
      this.logger.log(`Deleting note ${note.id} due to deleteOnView on share ${shareId} (viewCount: ${updatedConfig.viewCount})`);
      await this.prisma.note.delete({
        where: { id: note.id },
      });
    }

    return {
      id: note.id,
      encryptedContent: note.shareConfig.sharedEncryptedContent,
      encryptedTitle: note.shareConfig.sharedEncryptedTitle,
      // Prefer per-field share IVs; fallback to legacy shareIv
      iv: note.shareConfig.shareIv,
      ivTitle: note.shareConfig.shareIvTitle ?? note.shareConfig.shareIv,
      ivContent: note.shareConfig.shareIvContent ?? note.shareConfig.shareIv,
      color: note.color,
      shareId: note.shareId,
      updatedAt: note.updatedAt,
      owner: note.owner,
      deleteOnView: note.shareConfig.deleteOnView,
    };
  }

  async verifyShareKey(shareId: string, keyVerifier: string) {
    const note = await this.prisma.note.findFirst({
      where: { shareId },
      include: { shareConfig: true },
    });

    if (!note || !note.shareConfig) {
      throw new NotFoundException('Shared note not found');
    }

    const hashedVerifier = this.hashShareKey(
      keyVerifier,
      note.shareConfig.shareKeySalt,
    );

    return hashedVerifier === note.shareConfig.shareKeyVerifier;
  }

  async grantAccess(
    noteId: string,
    ownerId: string,
    dto: UpdateSharePermissionDto,
  ) {
    const note = await this.prisma.note.findUnique({
      where: { id: noteId },
    });

    if (!note) {
      throw new NotFoundException('Note not found');
    }

    if (note.ownerId !== ownerId) {
      throw new ForbiddenException('Only the owner can manage access');
    }

    if (!note.shareId) {
      throw new BadRequestException('Note is not shared');
    }

    // Find user by name if provided
    let targetUserId = dto.userId;
    if (dto.userName) {
      const user = await this.prisma.user.findUnique({
        where: { name: dto.userName },
      });
      if (!user) {
        throw new NotFoundException('User not found');
      }
      targetUserId = user.id;
    }

    if (!targetUserId) {
      throw new BadRequestException('User ID or username required');
    }

    // Create or update access
    const access = await this.prisma.sharedNoteAccess.upsert({
      where: {
        noteId_userId: {
          noteId,
          userId: targetUserId,
        },
      },
      create: {
        noteId,
        userId: targetUserId,
        permission: dto.permission,
      },
      update: {
        permission: dto.permission,
      },
    });

    return access;
  }

  async revokeAccess(noteId: string, ownerId: string, accessId: string) {
    const note = await this.prisma.note.findUnique({
      where: { id: noteId },
    });

    if (!note) {
      throw new NotFoundException('Note not found');
    }

    if (note.ownerId !== ownerId) {
      throw new ForbiddenException('Only the owner can manage access');
    }

    await this.prisma.sharedNoteAccess.delete({
      where: { id: accessId },
    });

    return { message: 'Access revoked' };
  }

  async removeShareLink(noteId: string, userId: string) {
    const note = await this.prisma.note.findUnique({
      where: { id: noteId },
      include: { shareConfig: true },
    });

    if (!note) {
      throw new NotFoundException('Note not found');
    }

    if (note.ownerId !== userId) {
      throw new ForbiddenException('Only the owner can remove sharing');
    }

    // Remove share config and all access
    if (note.shareConfig) {
      await this.prisma.sharedNoteConfig.delete({
        where: { noteId },
      });
    }

    await this.prisma.sharedNoteAccess.deleteMany({
      where: { noteId },
    });

    await this.prisma.note.update({
      where: { id: noteId },
      data: { shareId: null },
    });

    return { message: 'Sharing removed' };
  }

  async getSharedWithMe(userId: string) {
    const accesses = await this.prisma.sharedNoteAccess.findMany({
      where: { userId },
      include: {
        note: {
          select: {
            id: true,
            encryptedTitle: true,
            iv: true,
            color: true,
            shareId: true,
            owner: {
              select: {
                name: true,
              },
            },
          },
        },
      },
    });

    return accesses;
  }

  private hashShareKey(key: string, salt: string): string {
    return crypto
      .pbkdf2Sync(key, salt, 100000, 64, 'sha512')
      .toString('hex');
  }
}
