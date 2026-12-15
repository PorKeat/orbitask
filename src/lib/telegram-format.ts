export type TelegramAlertTextFormat = "COMPACT" | "DETAILED";

export type TelegramAlertTextInput = {
  format: TelegramAlertTextFormat;
  title: string;
  boardName: string;
  listTitle: string;
  actorName?: string | null;
  actionWithActor: string;
  actionWithoutActor: string;
  includeActor: boolean;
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
  const actionHtml = input.includeActor
    ? `<b>${escapeTelegramHtml(actorName)}</b> ${escapeTelegramHtml(input.actionWithActor)}`
    : escapeTelegramHtml(input.actionWithoutActor);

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
      ? [actionHtml, metaBlock].filter(Boolean).join("\n")
      : null;

  return (
    input.format === "COMPACT"
      ? [headerBlock, actionBlock, commentBlock].filter(Boolean).join("\n\n")
      : [headerBlock, actionHtml, metaBlock, commentBlock]
          .filter(Boolean)
          .join("\n\n")
  );
}
