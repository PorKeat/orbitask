-- Add a board-level workflow graph and remember each card's current node.
ALTER TABLE "Board" ADD COLUMN "workflow" JSONB;
ALTER TABLE "Card" ADD COLUMN "workflowNodeId" TEXT;

CREATE INDEX "Card_boardId_workflowNodeId_idx" ON "Card"("boardId", "workflowNodeId");
