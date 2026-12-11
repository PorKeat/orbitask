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
