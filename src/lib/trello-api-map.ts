import {
  parseTrelloBoard,
  type TrelloBoardSummary,
  type TrelloImportData,
} from "@/lib/trello-import";

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function idList(value: unknown): string[] {
  const ids: string[] = [];
  for (const entry of asArray(value)) {
    if (typeof entry === "string" && entry) {
      ids.push(entry);
      continue;
    }
    const record = asRecord(entry);
    const id = typeof record?.id === "string" ? record.id : "";
    if (id) ids.push(id);
  }
  return ids;
}

export type TrelloApiBoardPayload = {
  board: unknown;
  lists: unknown;
  labels: unknown;
  members: unknown;
  cards: unknown;
};

/**
 * Convert Trello REST API responses (board, lists, labels, members, cards with
 * nested checklists/attachments) into the same shape as a Trello JSON export
 * and run it through the existing import parser.
 */
export function mapTrelloApiBoardToImportData(
  payload: TrelloApiBoardPayload,
): TrelloImportData {
  const board = asRecord(payload.board);
  if (!board) {
    throw new Error("Trello returned an invalid board response.");
  }

  const rawCards: unknown[] = [];
  const rawChecklists: unknown[] = [];

  for (const entry of asArray(payload.cards)) {
    const card = asRecord(entry);
    if (!card) continue;
    const cardId = typeof card.id === "string" ? card.id : "";
    for (const checklistEntry of asArray(card.checklists)) {
      const checklist = asRecord(checklistEntry);
      if (!checklist) continue;
      rawChecklists.push({
        ...checklist,
        idCard: cardId,
      });
    }
    rawCards.push({
      ...card,
      idLabels: idList(card.idLabels ?? card.labels),
      idMembers: idList(card.idMembers ?? card.members),
      attachments: asArray(card.attachments),
    });
  }

  return parseTrelloBoard({
    id: board.id,
    name: board.name,
    desc: board.desc,
    lists: asArray(payload.lists),
    labels: asArray(payload.labels),
    members: asArray(payload.members).map((entry) => {
      const member = asRecord(entry);
      if (!member) return entry;
      return {
        ...member,
        fullName:
          typeof member.fullName === "string"
            ? member.fullName
            : typeof member.name === "string"
              ? member.name
              : "",
        username: typeof member.username === "string" ? member.username : "",
      };
    }),
    cards: rawCards,
    checklists: rawChecklists,
  });
}

export function mapTrelloAccount(raw: unknown) {
  const record = asRecord(raw);
  return {
    id: typeof record?.id === "string" ? record.id : "",
    fullName:
      typeof record?.fullName === "string"
        ? record.fullName
        : typeof record?.name === "string"
          ? record.name
          : "",
    username: typeof record?.username === "string" ? record.username : "",
    avatarUrl:
      typeof record?.avatarUrl === "string" ? record.avatarUrl : null,
  };
}

export function mapTrelloBoardSummaries(raw: unknown): TrelloBoardSummary[] {
  const boards: TrelloBoardSummary[] = [];
  const seen = new Set<string>();
  for (const entry of asArray(raw)) {
    const record = asRecord(entry);
    if (!record || typeof record.id !== "string" || !record.id) continue;
    if (record.closed === true || seen.has(record.id)) continue;
    seen.add(record.id);
    boards.push({
      id: record.id,
      name:
        typeof record.name === "string" && record.name.trim()
          ? record.name.trim()
          : "Untitled board",
      closed: false,
      dateLastActivity:
        typeof record.dateLastActivity === "string"
          ? record.dateLastActivity
          : null,
      url: typeof record.url === "string" ? record.url : null,
    });
  }
  return boards.sort((left, right) => {
    const leftTime = left.dateLastActivity
      ? Date.parse(left.dateLastActivity)
      : 0;
    const rightTime = right.dateLastActivity
      ? Date.parse(right.dateLastActivity)
      : 0;
    return rightTime - leftTime || left.name.localeCompare(right.name);
  });
}
