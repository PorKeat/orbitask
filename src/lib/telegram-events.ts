import "server-only";

import type { AuditEvent, Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";
import { escapeTelegramHtml, telegramAppUrl } from "@/lib/telegram";
import { telegramPriorityLabel } from "@/lib/telegram-shared";

const AUDIT_EVENT_TYPES: Record<string, string> = {
  "card.created": "card.created",
  "card.moved": "card.moved",
  "card.completed": "card.completed",
  "card.reopened": "card.completed",
  "comment.created": "comment.created",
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
      select: { id: true, events: true },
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
            select: { id: true, events: true },
          });

    const recipients = connections.filter((connection) =>
      connection.events.includes(eventType),
    );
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
    const actionText =
      event.action === "card.created"
        ? "created this card"
        : event.action === "card.moved"
          ? `moved this card to “${listTitle}”`
          : event.action === "card.completed"
            ? "completed this card"
            : event.action === "card.reopened"
              ? "reopened this card"
              : "commented on this card";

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
    const text = [
      `<b>${escapeTelegramHtml(`${board.name} · ${listTitle}`)}</b>`,
      `<b>${escapeTelegramHtml(card.title)}</b>`,
      `${escapeTelegramHtml(actorName)} ${escapeTelegramHtml(actionText)}`,
      meta.length > 0 ? escapeTelegramHtml(meta.join(" · ")) : null,
      commentExcerpt
        ? `<blockquote>${escapeTelegramHtml(commentExcerpt)}</blockquote>`
        : null,
    ]
      .filter(Boolean)
      .join("\n");

    const replyMarkup = {
      inline_keyboard: [
        [
          { text: "Open card", url: cardUrl },
          { text: "Open board", url: boardUrl },
        ],
      ],
    };

    await prisma.telegramOutbox.createMany({
      data: recipients.map((connection) => ({
        connectionId: connection.id,
        eventType,
        text,
        url: cardUrl,
        replyMarkup: replyMarkup as unknown as Prisma.InputJsonValue,
        dedupeKey: `audit:${event.id}:${connection.id}`,
      })),
      skipDuplicates: true,
    });
  } catch (error) {
    // Telegram delivery must never fail the action that produced the event.
    console.error("Could not queue Telegram alert", error);
  }
}
