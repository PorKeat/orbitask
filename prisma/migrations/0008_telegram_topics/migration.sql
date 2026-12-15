-- Track forum topics per Telegram chat and whether a connection's group is a forum.
ALTER TABLE "TelegramConnection" ADD COLUMN "isForum" BOOLEAN;

CREATE TABLE "TelegramChatTopic" (
    "id" TEXT NOT NULL,
    "chatId" TEXT NOT NULL,
    "threadId" INTEGER NOT NULL,
    "name" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TelegramChatTopic_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TelegramChatTopic_chatId_threadId_key" ON "TelegramChatTopic"("chatId", "threadId");
CREATE INDEX "TelegramChatTopic_chatId_idx" ON "TelegramChatTopic"("chatId");
