import "server-only";

import { prisma } from "@/lib/db";

type AuditInput = {
  workspaceId: string;
  boardId?: string | null;
  cardId?: string | null;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
};

/**
 * Audit writes are best-effort: a logging failure must never roll back the
 * user action that produced it.
 */
export async function recordAudit(input: AuditInput) {
  try {
    await prisma.auditEvent.create({
      data: {
        workspaceId: input.workspaceId,
        boardId: input.boardId ?? null,
        cardId: input.cardId ?? null,
        actorId: input.actorId,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        summary: input.summary,
      },
    });
  } catch (error) {
    console.error("Failed to write audit event", error);
  }
}

export function auditTime(date: Date | string) {
  return new Date(date).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
