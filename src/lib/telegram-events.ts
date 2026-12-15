import "server-only";

import { Prisma, type AuditEvent } from "@prisma/client";

import { prisma } from "@/lib/db";
import { escapeTelegramHtml, telegramAppUrl } from "@/lib/telegram";
import {
  normalizeTelegramAlertConfig,
  telegramPriorityLabel,
  telegramPriorityRank,
} from "@/lib/telegram-shared";

const AUDIT_EVENT_TYPES: Record<string, string> = {
  "card.created": "card.created",
  "card.moved": "card.moved",
  "card.completed": "card.completed",
  "card.reopened": "card.completed",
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
>;

function actionTexts(action: string, listTitle: string) {
  switch (action) {
    case "card.created":
      return { withActor: "created this card", withoutActor: "New card created" };
    case "card.moved":
      return {
        withActor: "moved this card",
        withoutActor: "Card moved",
      };
    case "card.completed":
      return { withActor: "completed this card", withoutActor: "Card completed" };
    case "card.reopened":
      return { withActor: "reopened this card", withoutActor: "Card reopened" };
    case "card.archived":
      return { withActor: "archived this card", withoutActor: "Card archived" };
    case "card.deleted":
      return { withActor: "deleted this card", withoutActor: "Card deleted" };
    case "card.restored":
      return { withActor: "restored this card", withoutActor: "Card restored" };
    default:
      return { withActor: "commented on this card", withoutActor: "New comment" };
  }
}

export async function enqueueTelegramAuditEvent(event: AuditEventInput) {
  try {
    const eventType = AUDIT_EVENT_TYPES[event.action];
    if (!eventType || !event.boardId) return;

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

    const recipients = connections.filter((connection) => {
      if (!connection.events.includes(eventType)) return false;
      const config = normalizeTelegramAlertConfig(connection.alertConfig);
      return !config.excludedBoardIds.includes(event.boardId!);
    });
    if (recipients.length === 0) return;

    const [board, card, actor] = await Promise.all([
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
    ]);
    if (!board || !card) return;

    const cardPriority = event.action.startsWith("comment.")
      ? card.priority
      : card.priority;
    const eligibleRecipients = recipients.filter((connection) => {
      const config = normalizeTelegramAlertConfig(connection.alertConfig);
      if (config.minPriority === "ANY") return true;
      return (
        telegramPriorityRank(cardPriority) >=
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
    const actionCopy = actionTexts(event.action, listTitle);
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

    const appUrl = telegramAppUrl();
    const cardUrl = `${appUrl}/b/${event.boardId}?card=${card.id}`;
    const boardUrl = `${appUrl}/b/${event.boardId}`;

    await prisma.telegramOutbox.createMany({
      data: eligibleRecipients.map((connection) => {
        const config = normalizeTelegramAlertConfig(connection.alertConfig);
        const titleLine = `<b>${escapeTelegramHtml(card.title)}</b>`;
        const contextLine = escapeTelegramHtml(
          `${board.name} › ${listTitle}`,
        );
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
