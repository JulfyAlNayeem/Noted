ALTER TABLE "notes" ADD COLUMN "deletedAt" TIMESTAMP(3);
CREATE INDEX "notes_deletedAt_idx" ON "notes"("deletedAt");
