import "server-only";

import { prisma } from "@/lib/db";

/**
 * Publish a lightweight board-change event through Postgres LISTEN/NOTIFY.
 * The realtime service fans this out to everyone in the board room.
 */
export async function notifyBoard(boardId: string, actorId: string) {
  const payload = JSON.stringify({ boardId, actorId, at: Date.now() });
  try {
    await prisma.$executeRaw`SELECT pg_notify('board_events', ${payload})`;
  } catch (error) {
    console.error("Failed to publish realtime event", error);
  }
}

/** Publish a change to every board room in a workspace. */
export async function notifyWorkspace(workspaceId: string, actorId: string) {
  const payload = JSON.stringify({
    workspaceId,
    actorId,
    at: Date.now(),
  });
  try {
    await prisma.$executeRaw`SELECT pg_notify('workspace_events', ${payload})`;
  } catch (error) {
    console.error("Failed to publish workspace event", error);
  }

  const boards = await prisma.board.findMany({
    where: { workspaceId },
    select: { id: true },
  });
  await Promise.all(boards.map((board) => notifyBoard(board.id, actorId)));
}
