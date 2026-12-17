import type { TelegramEventType } from "@/lib/telegram-shared";

export type TelegramAlertTextFormat = "COMPACT" | "DETAILED";

export type TelegramAlertActionCopy = {
  byActor: string;
  withoutActor: string;
};

export function buildTelegramActionCopy(input: {
  action: string;
  eventType: TelegramEventType;
  assigneeName?: string | null;
  moveTargetLabel?: string | null;
}): TelegramAlertActionCopy {
  const assignee = input.assigneeName?.trim() || "a teammate";
  const target = input.moveTargetLabel?.trim();

  switch (input.eventType) {
    case "card.created":
      return { byActor: "Created", withoutActor: "New card created" };
    case "card.assigned":
      return input.action === "card.unassigned"
        ? {
            byActor: `Unassigned from ${assignee}`,
            withoutActor: `Unassigned from ${assignee}`,
          }
        : { byActor: "Assigned", withoutActor: "Assigned" };
    case "card.moved":
      return target
        ? { byActor: `Moved to ${target}`, withoutActor: `Moved to ${target}` }
        : { byActor: "Moved this card", withoutActor: "Card moved" };
    case "card.completed":
      if (input.action === "card.reopened") {
        return {
          byActor: target ? `Reopened in ${target}` : "Reopened",
          withoutActor: target ? `Reopened in ${target}` : "Card reopened",
        };
      }
      if (target) {
        return {
          byActor: `Moved to ${target}`,
          withoutActor: `Moved to ${target}`,
        };
      }
      return { byActor: "Completed", withoutActor: "Card completed" };
    case "card.archived":
      if (input.action === "card.deleted") {
        return { byActor: "Deleted", withoutActor: "Card deleted" };
      }
      if (input.action === "card.restored") {
        return { byActor: "Restored", withoutActor: "Card restored" };
      }
      return { byActor: "Archived", withoutActor: "Card archived" };
    default:
      return { byActor: "Commented", withoutActor: "New comment" };
  }
}

export type TelegramAlertTextInput = {
  format: TelegramAlertTextFormat;
  title: string;
  boardName: string;
  listTitle: string;
  actorName?: string | null;
  actionByActor: string;
  actionWithoutActor: string;
  includeActor: boolean;
  handlers?: string[];
  meta: string[];
  includeMeta: boolean;
  comment?: string | null;
  includeComment: boolean;
};

export function escapeTelegramHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

/**
 * Build a clean Telegram HTML alert with consistent blocks:
 * header (title + board/list), action, metadata lines, then comment.
 */
export function buildTelegramAlertText(input: TelegramAlertTextInput) {
  const titleHtml = `<b>${escapeTelegramHtml(input.title)}</b>`;
  const listTitle = input.listTitle.trim();
  const contextHtml = `<i>${escapeTelegramHtml(input.boardName)}${listTitle ? ` › ${escapeTelegramHtml(listTitle)}` : ""}</i>`;
  const headerBlock = `${titleHtml}\n${contextHtml}`;

  const actorName = input.actorName?.trim() || "A teammate";
  const actionHtml = `• ${
    input.includeActor
      ? `${escapeTelegramHtml(input.actionByActor)} by <b>${escapeTelegramHtml(actorName)}</b>`
      : escapeTelegramHtml(input.actionWithoutActor)
  }`;
  const handlerNames = (input.handlers ?? [])
    .map((name) => name.trim())
    .filter(Boolean);
  const visibleHandlers = handlerNames.slice(0, 3).join(", ");
  const extraHandlers = handlerNames.length - 3;
  const handlerHtml =
    handlerNames.length > 0
      ? `• Handled by ${escapeTelegramHtml(
          extraHandlers > 0
            ? `${visibleHandlers} +${extraHandlers} more`
            : visibleHandlers,
        )}`
      : null;
  const actionLines = [actionHtml, handlerHtml].filter(Boolean).join("\n");

  const metaBlock =
    input.includeMeta && input.meta.length > 0
      ? input.meta
          .map((line) => `<i>${escapeTelegramHtml(line)}</i>`)
          .join("\n")
      : null;

  const commentBlock =
    input.includeComment && input.comment?.trim()
      ? `<blockquote>${escapeTelegramHtml(input.comment.trim())}</blockquote>`
      : null;

  const actionBlock =
    input.format === "COMPACT"
      ? [actionLines, metaBlock].filter(Boolean).join("\n")
      : null;

  return input.format === "COMPACT"
    ? [headerBlock, actionBlock, commentBlock].filter(Boolean).join("\n\n")
    : [headerBlock, actionLines, metaBlock, commentBlock]
        .filter(Boolean)
        .join("\n\n");
}
