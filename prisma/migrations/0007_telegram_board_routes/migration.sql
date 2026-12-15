-- Per-board Telegram alert controls inside a workspace destination.
CREATE TABLE "TelegramBoardRoute" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "boardId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TelegramBoardRoute_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TelegramBoardRoute_boardId_key" ON "TelegramBoardRoute"("boardId");
CREATE UNIQUE INDEX "TelegramBoardRoute_workspaceId_boardId_key" ON "TelegramBoardRoute"("workspaceId", "boardId");
CREATE INDEX "TelegramBoardRoute_workspaceId_idx" ON "TelegramBoardRoute"("workspaceId");

ALTER TABLE "TelegramBoardRoute" ADD CONSTRAINT "TelegramBoardRoute_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TelegramBoardRoute" ADD CONSTRAINT "TelegramBoardRoute_boardId_fkey" FOREIGN KEY ("boardId") REFERENCES "Board"("id") ON DELETE CASCADE ON UPDATE CASCADE;
