import "server-only";

import { prisma } from "@/lib/db";

/**
 * Publish a lightweight board-change event through Postgres LISTEN/NOTIFY.
 * The realtime service fans this out to everyone in the board room.
 */
export async function notifyBoard(
  boardId: string,
  actorId: string,
  meta?: { kind?: "comment"; cardId?: string; delta?: number },
) {
  const payload = JSON.stringify({
    boardId,
    actorId,
    at: Date.now(),
    ...meta,
  });
  try {
    await prisma.$executeRaw`SELECT pg_notify('board_events', ${payload})`;
  } catch (error) {
    console.error("Failed to publish realtime event", error);
  }
}

/**
 * Publish a workspace-level change. Board-specific actions also call
 * notifyBoard so an open board refreshes; workspace-level actions do not need
 * to fan out to every board room.
 */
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
}

/**
 * Publish a notification event to one user. Used for alerts that should reach
 * the user even when they are not viewing the affected board.
 */
export async function notifyUser(userId: string, actorId?: string) {
  const payload = JSON.stringify({
    userId,
    actorId: actorId ?? null,
    at: Date.now(),
  });
  try {
    await prisma.$executeRaw`SELECT pg_notify('user_events', ${payload})`;
  } catch (error) {
    console.error("Failed to publish realtime event", error);
  }
}
