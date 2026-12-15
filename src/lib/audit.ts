import "server-only";

import { prisma } from "@/lib/db";
import {
  enqueueTelegramAuditEvent,
  type TelegramAuditMetadata,
} from "@/lib/telegram-events";

type AuditInput = {
  workspaceId: string;
  boardId?: string | null;
  cardId?: string | null;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
  telegram?: TelegramAuditMetadata;
};

/**
 * Audit writes are best-effort: a logging failure must never roll back the
 * user action that produced it.
 */
export async function recordAudit(input: AuditInput) {
  try {
    const event = await prisma.auditEvent.create({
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
      select: {
        id: true,
        workspaceId: true,
        boardId: true,
        cardId: true,
        actorId: true,
        action: true,
        entityId: true,
        summary: true,
      },
    });
    await enqueueTelegramAuditEvent({
      ...event,
      telegram: input.telegram,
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
