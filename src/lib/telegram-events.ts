import "server-only";

import { Prisma, type AuditEvent } from "@prisma/client";

import { prisma } from "@/lib/db";
import { escapeTelegramHtml, telegramAppUrl } from "@/lib/telegram";
import {
  normalizeTelegramAlertConfig,
  telegramMoveAlertMatches,
  telegramPriorityLabel,
  telegramPriorityRank,
  type TelegramAlertConfig,
  type TelegramEventType,
} from "@/lib/telegram-shared";

export type TelegramAuditMetadata = {
  moveTargetId?: string;
  moveTargetLabel?: string;
  moveTargetKind?: "list" | "status";
  completionChanged?: "completed" | "reopened";
  assigneeId?: string;
  assigneeName?: string;
};

const AUDIT_EVENT_TYPES: Record<string, TelegramEventType> = {
  "card.created": "card.created",
  "card.assigned": "card.assigned",
  "card.unassigned": "card.assigned",
  "card.moved": "card.moved",
  "card.completed": "card.completed",
  "card.reopened": "card.completed",
  "card.workflow_transition": "card.moved",
  "comment.created": "comment.created",
  "card.archived": "card.archived",
  "card.deleted": "card.archived",
  "card.restored": "card.archived",
};

type AuditEventInput = Pick<
  AuditEvent,
  | "id"
  | "workspaceId"
  | "boardId"
  | "cardId"
  | "actorId"
  | "action"
  | "entityId"
  | "summary"
> & {
  telegram?: TelegramAuditMetadata;
};

function actionTexts(
  action: string,
  eventType: TelegramEventType,
  telegram?: TelegramAuditMetadata,
) {
  const assignee = telegram?.assigneeName || "a teammate";
  if (eventType === "card.created") {
    return { withActor: "created this card", withoutActor: "New card created" };
  }
  if (eventType === "card.assigned") {
    return action === "card.unassigned"
      ? {
          withActor: `unassigned this card from ${assignee}`,
          withoutActor: `Unassigned from ${assignee}`,
        }
      : {
          withActor: `assigned this card to ${assignee}`,
          withoutActor: `Assigned to ${assignee}`,
        };
  }
  if (eventType === "card.moved") {
    return { withActor: "moved this card", withoutActor: "Card moved" };
  }
  if (eventType === "card.completed") {
    return action === "card.reopened"
      ? { withActor: "reopened this card", withoutActor: "Card reopened" }
      : { withActor: "completed this card", withoutActor: "Card completed" };
  }
  if (eventType === "card.archived") {
    if (action === "card.deleted") {
      return { withActor: "deleted this card", withoutActor: "Card deleted" };
    }
    if (action === "card.restored") {
      return { withActor: "restored this card", withoutActor: "Card restored" };
    }
    return { withActor: "archived this card", withoutActor: "Card archived" };
  }
  return { withActor: "commented on this card", withoutActor: "New comment" };
}

function resolveConnectionEventType({
  action,
  eventType,
  events,
  config,
  destinationId,
}: {
  action: string;
  eventType: TelegramEventType;
  events: string[];
  config: TelegramAlertConfig;
  destinationId?: string | null;
}): TelegramEventType | null {
  if (eventType === "card.completed") {
    if (events.includes("card.completed")) return "card.completed";
    // Moving into a Done flow step is also a destination move. Honor the
    // move alert targets when completed alerts are turned off.
    if (
      action !== "card.completed" &&
      action !== "card.reopened" &&
      destinationId &&
      events.includes("card.moved") &&
      telegramMoveAlertMatches(config, destinationId)
    ) {
      return "card.moved";
    }
    // A move into a Done flow step is recorded as card.completed with move
    // metadata. Let move-only destinations opt into it as a fallback.
    if (
      action === "card.completed" &&
      destinationId &&
      events.includes("card.moved") &&
      telegramMoveAlertMatches(config, destinationId)
    ) {
      return "card.moved";
    }
    return null;
  }
  if (eventType === "card.moved") {
    if (!events.includes("card.moved")) return null;
    if (!telegramMoveAlertMatches(config, destinationId)) return null;
    return "card.moved";
  }
  return events.includes(eventType) ? eventType : null;
}

export async function enqueueTelegramAuditEvent(event: AuditEventInput) {
  try {
    const baseEventType = AUDIT_EVENT_TYPES[event.action];
    if (!baseEventType || !event.boardId) return;

    const boardRoute = await prisma.telegramBoardRoute.findUnique({
      where: { boardId: event.boardId },
      select: { enabled: true, workspaceId: true },
    });
    if (boardRoute && !boardRoute.enabled) return;

    const boardConnections = await prisma.telegramConnection.findMany({
      where: {
        workspaceId: event.workspaceId,
        boardId: event.boardId,
        isActive: true,
      },
      select: { id: true, boardId: true, events: true, alertConfig: true },
    });

    // A board connection overrides workspace defaults.
    const connections =
      boardConnections.length > 0
        ? boardConnections
        : await prisma.telegramConnection.findMany({
            where: {
              workspaceId: event.workspaceId,
              boardId: null,
              isActive: true,
            },
            select: { id: true, boardId: true, events: true, alertConfig: true },
          });
    if (connections.length === 0) return;

    const destinationId = event.telegram?.moveTargetId ?? null;
    const recipientPlans = connections.flatMap((connection) => {
      const config = normalizeTelegramAlertConfig(connection.alertConfig);
      if (config.excludedBoardIds.includes(event.boardId!)) return [];
      const eventType = resolveConnectionEventType({
        action: event.action,
        eventType: baseEventType,
        events: connection.events,
        config,
        destinationId,
      });
      if (!eventType) return [];
      return [{ connection, eventType, config }];
    });
    if (recipientPlans.length === 0) return;

    const [board, card, actor, assignee] = await Promise.all([
      prisma.board.findUnique({
        where: { id: event.boardId },
        select: { name: true },
      }),
      event.cardId
        ? prisma.card.findUnique({
            where: { id: event.cardId },
            select: {
              id: true,
              title: true,
              priority: true,
              dueAt: true,
              list: { select: { title: true } },
            },
          })
        : Promise.resolve(null),
      event.actorId
        ? prisma.user.findUnique({
            where: { id: event.actorId },
            select: { name: true },
          })
        : Promise.resolve(null),
      event.telegram?.assigneeId
        ? prisma.user.findUnique({
            where: { id: event.telegram.assigneeId },
            select: { name: true, email: true },
          })
        : Promise.resolve(null),
    ]);
    if (!board || !card) return;

    const telegram: TelegramAuditMetadata | undefined = event.telegram
      ? {
          ...event.telegram,
          assigneeName:
            event.telegram.assigneeName ??
            assignee?.name ??
            assignee?.email ??
            undefined,
        }
      : undefined;

    const eligibleRecipients = recipientPlans.filter(({ config }) => {
      if (config.minPriority === "ANY") return true;
      return (
        telegramPriorityRank(card.priority) >=
        telegramPriorityRank(config.minPriority)
      );
    });
    if (eligibleRecipients.length === 0) return;

    let commentExcerpt: string | null = null;
    if (event.action === "comment.created" && event.entityId) {
      const comment = await prisma.comment.findUnique({
        where: { id: event.entityId },
        select: { body: true },
      });
      commentExcerpt = comment?.body.trim().slice(0, 240) ?? null;
    }

    const actorName = actor?.name ?? "A teammate";
    const listTitle = card.list.title;
    const meta: string[] = [];
    if (card.priority && card.priority !== "NONE") {
      meta.push(`Priority: ${telegramPriorityLabel(card.priority)}`);
    }
    if (card.dueAt) {
      meta.push(
        `Due: ${new Intl.DateTimeFormat("en-US", {
          month: "short",
          day: "numeric",
          timeZone: "UTC",
        }).format(card.dueAt)}`,
      );
    }
    if (
      telegram?.moveTargetLabel &&
      (telegram.moveTargetKind === "status" ||
        telegram.moveTargetLabel !== listTitle)
    ) {
      meta.push(`Status: ${telegram.moveTargetLabel}`);
    }

    const appUrl = telegramAppUrl();
    const cardUrl = `${appUrl}/b/${event.boardId}?card=${card.id}`;
    const boardUrl = `${appUrl}/b/${event.boardId}`;

    await prisma.telegramOutbox.createMany({
      data: eligibleRecipients.map(({ connection, eventType, config }) => {
        const titleLine = `<b>${escapeTelegramHtml(card.title)}</b>`;
        const contextLine = escapeTelegramHtml(
          `${board.name} › ${listTitle}`,
        );
        const actionCopy = actionTexts(event.action, eventType, telegram);
        const actionLine = config.includeActor
          ? `<b>${escapeTelegramHtml(actorName)}</b> ${escapeTelegramHtml(actionCopy.withActor)}`
          : escapeTelegramHtml(actionCopy.withoutActor);
        const metaLine =
          config.includeMeta && meta.length > 0
            ? escapeTelegramHtml(meta.join(" · "))
            : null;
        const commentLine =
          config.includeComment && commentExcerpt
            ? `<blockquote>${escapeTelegramHtml(commentExcerpt)}</blockquote>`
            : null;

        const text =
          config.format === "DETAILED"
            ? [
                `${titleLine}\n${contextLine}`,
                [actionLine, metaLine, commentLine]
                  .filter(Boolean)
                  .join("\n"),
              ]
                .filter(Boolean)
                .join("\n\n")
            : [
                `${titleLine}\n${contextLine} · ${actionLine}`,
                [metaLine, commentLine].filter(Boolean).join("\n"),
              ]
                .filter(Boolean)
                .join("\n\n");
        const replyMarkup = config.includeLinks
          ? ({
              inline_keyboard: [
                [
                  { text: "Open card", url: cardUrl, style: "primary" },
                  { text: "Open board", url: boardUrl },
                ],
              ],
            } as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull;
        return {
          connectionId: connection.id,
          eventType,
          text,
          url: cardUrl,
          replyMarkup,
          dedupeKey: `audit:${event.id}:${connection.id}`,
        };
      }),
      skipDuplicates: true,
    });
  } catch (error) {
    // Telegram delivery must never fail the action that produced the event.
    console.error("Could not queue Telegram alert", error);
  }
}
