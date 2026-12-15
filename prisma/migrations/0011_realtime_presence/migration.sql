-- Shared realtime presence across multiple replicas.
CREATE TABLE "RealtimePresence" (
    "socketId" TEXT NOT NULL,
    "instanceId" TEXT NOT NULL,
    "boardId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RealtimePresence_pkey" PRIMARY KEY ("instanceId", "socketId")
);

CREATE INDEX "RealtimePresence_boardId_idx" ON "RealtimePresence"("boardId");
CREATE INDEX "RealtimePresence_updatedAt_idx" ON "RealtimePresence"("updatedAt");
