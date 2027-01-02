import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ScheduledTasksService {
  private readonly logger = new Logger(ScheduledTasksService.name);

  constructor(private prisma: PrismaService) {}

  // Run every minute to check for scheduled deletions
  @Cron(CronExpression.EVERY_MINUTE)
  async handleScheduledDeletions() {
    const now = new Date();
    const recycleCutoff = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    try {
      // Find notes that need to be deleted
      const notesToDelete = await this.prisma.note.findMany({
        where: {
          OR: [
            { scheduledDelete: { lte: now } },
            { deletedAt: { lte: recycleCutoff } },
          ],
        },
        select: { id: true },
      });

      if (notesToDelete.length === 0) {
        return;
      }

      let deletedCount = 0;

      // Delete related records and the note itself one-by-one to avoid transactions
      for (const n of notesToDelete) {
        try {
          await this.prisma.sharedNoteAccess.deleteMany({ where: { noteId: n.id } });
          await this.prisma.sharedNoteConfig.deleteMany({ where: { noteId: n.id } });
          await this.prisma.note.delete({ where: { id: n.id } });
          deletedCount++;
        } catch (innerErr) {
          // Log but continue processing other notes
          this.logger.error(`Failed to delete scheduled note ${n.id}`, innerErr as any);
        }
      }

      if (deletedCount > 0) {
        this.logger.log(`Deleted ${deletedCount} scheduled note(s)`);
      }
    } catch (error) {
      this.logger.error('Error processing scheduled deletions', error);
    }
  }
}
