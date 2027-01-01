-- CreateEnum
CREATE TYPE "NotePermission" AS ENUM ('READ', 'WRITE');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "encryptionKeySalt" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notes" (
    "id" UUID NOT NULL,
    "encryptedContent" TEXT NOT NULL,
    "encryptedTitle" TEXT NOT NULL,
    "iv" TEXT NOT NULL,
    "ivTitle" TEXT,
    "ivContent" TEXT,
    "color" TEXT NOT NULL DEFAULT '#ffffff',
    "isPinned" BOOLEAN NOT NULL DEFAULT false,
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "scheduledDelete" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "ownerId" UUID NOT NULL,
    "shareId" TEXT,

    CONSTRAINT "notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shared_note_configs" (
    "id" UUID NOT NULL,
    "encryptedShareKey" TEXT NOT NULL,
    "shareKeyVerifier" TEXT NOT NULL,
    "shareKeySalt" TEXT NOT NULL,
    "sharedEncryptedTitle" TEXT NOT NULL,
    "sharedEncryptedContent" TEXT NOT NULL,
    "shareIv" TEXT NOT NULL,
    "shareIvTitle" TEXT,
    "shareIvContent" TEXT,
    "deleteOnView" BOOLEAN NOT NULL DEFAULT false,
    "viewCount" INTEGER NOT NULL DEFAULT 0,
    "noteId" UUID NOT NULL,

    CONSTRAINT "shared_note_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shared_note_access" (
    "id" UUID NOT NULL,
    "permission" "NotePermission" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "noteId" UUID NOT NULL,
    "userId" UUID,

    CONSTRAINT "shared_note_access_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_name_key" ON "users"("name");

-- CreateIndex
CREATE INDEX "notes_ownerId_idx" ON "notes"("ownerId");

-- CreateIndex
CREATE INDEX "notes_scheduledDelete_idx" ON "notes"("scheduledDelete");

-- CreateIndex
CREATE INDEX "notes_shareId_idx" ON "notes"("shareId");

-- CreateIndex
CREATE UNIQUE INDEX "shared_note_configs_noteId_key" ON "shared_note_configs"("noteId");

-- CreateIndex
CREATE UNIQUE INDEX "shared_note_access_noteId_userId_key" ON "shared_note_access"("noteId", "userId");

-- AddForeignKey
ALTER TABLE "notes" ADD CONSTRAINT "notes_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shared_note_configs" ADD CONSTRAINT "shared_note_configs_noteId_fkey" FOREIGN KEY ("noteId") REFERENCES "notes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shared_note_access" ADD CONSTRAINT "shared_note_access_noteId_fkey" FOREIGN KEY ("noteId") REFERENCES "notes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shared_note_access" ADD CONSTRAINT "shared_note_access_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

