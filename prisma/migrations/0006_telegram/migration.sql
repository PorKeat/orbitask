-- Telegram connections, templates, account links, and durable outbox.
CREATE TYPE "TelegramStatus" AS ENUM ('PENDING', 'SENDING', 'SENT', 'FAILED');

CREATE TABLE "TelegramConnection" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "boardId" TEXT,
    "chatId" TEXT NOT NULL,
    "chatTitle" TEXT,
    "chatType" TEXT NOT NULL DEFAULT 'supergroup',
    "messageThreadId" INTEGER,
    "topicName" TEXT,
    "events" TEXT[] NOT NULL DEFAULT ARRAY['card.created', 'card.moved', 'card.completed', 'comment.created']::TEXT[],
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TelegramConnection_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TelegramTemplate" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "command" TEXT,
    "boardId" TEXT NOT NULL,
    "listId" TEXT NOT NULL,
    "titlePattern" TEXT NOT NULL DEFAULT '{title}',
    "descriptionPattern" TEXT,
    "defaultPriority" "Priority" NOT NULL DEFAULT 'NONE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TelegramTemplate_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TelegramToken" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "workspaceId" TEXT,
    "boardId" TEXT,
    "telegramUserId" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TelegramToken_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TelegramUserLink" (
    "telegramUserId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "username" TEXT,
    "firstName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TelegramUserLink_pkey" PRIMARY KEY ("telegramUserId")
);

CREATE TABLE "TelegramOutbox" (
    "id" TEXT NOT NULL,
    "connectionId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "url" TEXT,
    "replyMarkup" JSONB,
    "dedupeKey" TEXT NOT NULL,
    "status" "TelegramStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "scheduledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TelegramOutbox_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TelegramUpdate" (
    "updateId" TEXT NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TelegramUpdate_pkey" PRIMARY KEY ("updateId")
);

CREATE UNIQUE INDEX "TelegramToken_tokenHash_key" ON "TelegramToken"("tokenHash");
CREATE UNIQUE INDEX "TelegramUserLink_userId_key" ON "TelegramUserLink"("userId");
CREATE UNIQUE INDEX "TelegramOutbox_dedupeKey_key" ON "TelegramOutbox"("dedupeKey");
CREATE INDEX "TelegramConnection_workspaceId_boardId_idx" ON "TelegramConnection"("workspaceId", "boardId");
CREATE INDEX "TelegramConnection_workspaceId_isActive_idx" ON "TelegramConnection"("workspaceId", "isActive");
CREATE INDEX "TelegramTemplate_workspaceId_idx" ON "TelegramTemplate"("workspaceId");
CREATE INDEX "TelegramTemplate_boardId_idx" ON "TelegramTemplate"("boardId");
CREATE INDEX "TelegramToken_userId_purpose_usedAt_idx" ON "TelegramToken"("userId", "purpose", "usedAt");
CREATE INDEX "TelegramToken_telegramUserId_purpose_usedAt_idx" ON "TelegramToken"("telegramUserId", "purpose", "usedAt");
CREATE INDEX "TelegramToken_workspaceId_idx" ON "TelegramToken"("workspaceId");
CREATE INDEX "TelegramOutbox_status_scheduledAt_idx" ON "TelegramOutbox"("status", "scheduledAt");
CREATE INDEX "TelegramOutbox_connectionId_idx" ON "TelegramOutbox"("connectionId");

ALTER TABLE "TelegramConnection" ADD CONSTRAINT "TelegramConnection_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TelegramConnection" ADD CONSTRAINT "TelegramConnection_boardId_fkey" FOREIGN KEY ("boardId") REFERENCES "Board"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TelegramConnection" ADD CONSTRAINT "TelegramConnection_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TelegramTemplate" ADD CONSTRAINT "TelegramTemplate_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TelegramTemplate" ADD CONSTRAINT "TelegramTemplate_boardId_fkey" FOREIGN KEY ("boardId") REFERENCES "Board"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TelegramTemplate" ADD CONSTRAINT "TelegramTemplate_listId_fkey" FOREIGN KEY ("listId") REFERENCES "List"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TelegramToken" ADD CONSTRAINT "TelegramToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TelegramToken" ADD CONSTRAINT "TelegramToken_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TelegramToken" ADD CONSTRAINT "TelegramToken_boardId_fkey" FOREIGN KEY ("boardId") REFERENCES "Board"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TelegramUserLink" ADD CONSTRAINT "TelegramUserLink_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TelegramOutbox" ADD CONSTRAINT "TelegramOutbox_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "TelegramConnection"("id") ON DELETE CASCADE ON UPDATE CASCADE;
