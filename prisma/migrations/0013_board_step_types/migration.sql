-- Board-level custom step types for the workflow editor.
CREATE TABLE "BoardStepType" (
    "id" TEXT NOT NULL,
    "boardId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "icon" TEXT NOT NULL DEFAULT 'circle-dot',
    "color" TEXT NOT NULL DEFAULT '#3B82F6',
    "behaviors" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BoardStepType_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "BoardStepType_boardId_idx" ON "BoardStepType"("boardId");

ALTER TABLE "BoardStepType" ADD CONSTRAINT "BoardStepType_boardId_fkey"
FOREIGN KEY ("boardId") REFERENCES "Board"("id") ON DELETE CASCADE ON UPDATE CASCADE;
