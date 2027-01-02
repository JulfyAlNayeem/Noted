import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateNoteDto } from './dto/create-note.dto';
import { UpdateNoteDto } from './dto/update-note.dto';

@Injectable()
export class NotesService {
  constructor(private prisma: PrismaService) {}

  async create(userId: string, dto: CreateNoteDto) {
    const note = await this.prisma.note.create({
      data: {
        encryptedContent: dto.encryptedContent,
        encryptedTitle: dto.encryptedTitle,
        // Store per-field IVs when provided, otherwise fallback to legacy iv or use ivTitle/ivContent
        iv: dto.iv ?? dto.ivTitle ?? '',
        ivTitle: dto.ivTitle ?? dto.iv,
        ivContent: dto.ivContent ?? dto.iv,
        color: dto.color,
        scheduledDelete: dto.scheduledDelete,
        ownerId: userId,
      },
    });

    return note;
  }

  async findAllByUser(userId: string) {
    const notes = await this.prisma.note.findMany({
      where: {
        ownerId: userId,
        isArchived: false,
        deletedAt: null,
      },
      orderBy: [
        { isPinned: 'desc' },
        { updatedAt: 'desc' },
      ],
      select: {
        id: true,
        encryptedContent: true,
        encryptedTitle: true,
        iv: true,
        ivTitle: true,
        ivContent: true,
        color: true,
        isPinned: true,
        isArchived: true,
        scheduledDelete: true,
        shareId: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return notes;
  }

  async findArchivedByUser(userId: string) {
    const notes = await this.prisma.note.findMany({
      where: {
        ownerId: userId,
        isArchived: true,
        deletedAt: null,
      },
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        encryptedContent: true,
        encryptedTitle: true,
        iv: true,
        ivTitle: true,
        ivContent: true,
        color: true,
        isPinned: true,
        isArchived: true,
        scheduledDelete: true,
        shareId: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return notes;
  }

  async findDeletedByUser(userId: string) {
    return this.prisma.note.findMany({
      where: { ownerId: userId, deletedAt: { not: null } },
      orderBy: { deletedAt: 'desc' },
    });
  }

  async restore(noteId: string, userId: string) {
    const note = await this.prisma.note.findUnique({ where: { id: noteId } });
    if (!note || note.ownerId !== userId || !note.deletedAt) throw new NotFoundException('Deleted note not found');
    return this.prisma.note.update({ where: { id: noteId }, data: { deletedAt: null } });
  }

  async emptyRecycleBin(userId: string) {
    const deleted = await this.prisma.note.findMany({ where: { ownerId: userId, deletedAt: { not: null } }, select: { id: true } });
    for (const note of deleted) {
      await this.prisma.sharedNoteAccess.deleteMany({ where: { noteId: note.id } });
      await this.prisma.sharedNoteConfig.deleteMany({ where: { noteId: note.id } });
      await this.prisma.note.delete({ where: { id: note.id } });
    }
    return { deleted: deleted.length };
  }

  async findOne(noteId: string, userId: string) {
    const note = await this.prisma.note.findUnique({
      where: { id: noteId },
      include: {
        shareConfig: true,
        sharedWith: {
          select: {
            id: true,
            permission: true,
            userId: true,
            user: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
    });

    if (!note) {
      throw new NotFoundException('Note not found');
    }

    if (note.ownerId !== userId) {
      // Check if user has access through sharing
      const hasAccess = note.sharedWith.some(
        (access) => access.userId === userId,
      );
      if (!hasAccess) {
        throw new ForbiddenException('Access denied');
      }
    }

    return note;
  }

  async update(noteId: string, userId: string, dto: UpdateNoteDto) {
    const note = await this.prisma.note.findUnique({
      where: { id: noteId },
      include: {
        sharedWith: true,
      },
    });

    if (!note) {
      throw new NotFoundException('Note not found');
    }

    // Check ownership or write permission
    const isOwner = note.ownerId === userId;
    const hasWriteAccess = note.sharedWith.some(
      (access) => access.userId === userId && access.permission === 'WRITE',
    );

    if (!isOwner && !hasWriteAccess) {
      throw new ForbiddenException('Access denied');
    }

    const updatedNote = await this.prisma.note.update({
      where: { id: noteId },
      data: {
        encryptedContent: dto.encryptedContent,
        encryptedTitle: dto.encryptedTitle,
        // Update per-field IVs when provided
        iv: dto.iv ?? undefined,
        ivTitle: dto.ivTitle ?? dto.iv ?? undefined,
        ivContent: dto.ivContent ?? dto.iv ?? undefined,
        color: dto.color,
        isPinned: dto.isPinned,
        isArchived: dto.isArchived,
        scheduledDelete: dto.scheduledDelete,
      },
    });

    return updatedNote;
  }

  async delete(noteId: string, userId: string) {
    const note = await this.prisma.note.findUnique({
      where: { id: noteId },
    });

    if (!note) {
      throw new NotFoundException('Note not found');
    }

    if (note.ownerId !== userId) {
      throw new ForbiddenException('Only the owner can delete this note');
    }

    await this.prisma.note.update({ where: { id: noteId }, data: { deletedAt: new Date() } });

    return { message: 'Note deleted successfully' };
  }

  async permanentlyDelete(noteId: string, userId: string) {
    const note = await this.prisma.note.findUnique({ where: { id: noteId } });
    if (!note || note.ownerId !== userId || !note.deletedAt) throw new NotFoundException('Deleted note not found');
    await this.prisma.sharedNoteAccess.deleteMany({ where: { noteId } });
    await this.prisma.sharedNoteConfig.deleteMany({ where: { noteId } });
    await this.prisma.note.delete({ where: { id: noteId } });
    return { message: 'Note permanently deleted' };
  }

  async togglePin(noteId: string, userId: string) {
    const note = await this.prisma.note.findUnique({
      where: { id: noteId },
    });

    if (!note) {
      throw new NotFoundException('Note not found');
    }

    if (note.ownerId !== userId) {
      throw new ForbiddenException('Access denied');
    }

    const updatedNote = await this.prisma.note.update({
      where: { id: noteId },
      data: {
        isPinned: !note.isPinned,
      },
    });

    return updatedNote;
  }

  async toggleArchive(noteId: string, userId: string) {
    const note = await this.prisma.note.findUnique({
      where: { id: noteId },
    });

    if (!note) {
      throw new NotFoundException('Note not found');
    }

    if (note.ownerId !== userId) {
      throw new ForbiddenException('Access denied');
    }

    const updatedNote = await this.prisma.note.update({
      where: { id: noteId },
      data: {
        isArchived: !note.isArchived,
      },
    });

    return updatedNote;
  }
}
