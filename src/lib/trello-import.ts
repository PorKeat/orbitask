/**
 * Client-safe parser and normalizer for Trello board exports.
 *
 * Trello exports are large, loosely typed JSON documents. We only keep the
 * fields Orbitask can faithfully represent, clamp strings to the same limits
 * the app enforces, and leave out comments, actions, and custom fields. Image
 * attachment references are kept so the importer can copy the bytes on
 * request; other files remain in Trello.
 */

/**
 * Public Trello API key for the Orbitask import app. Trello API keys are
 * public identifiers; the read-only user token is the secret and is only
 * requested when someone chooses to copy card images.
 */
export const TRELLO_APP_KEY =
  process.env.NEXT_PUBLIC_TRELLO_API_KEY ?? "01116ed2217147f546aa6bd52dcc35e2";

export function trelloAuthorizeUrl(input: {
  key: string;
  returnUrl?: string;
  expiration?: "1day" | "30days" | "never";
}) {
  const url = new URL("https://trello.com/1/authorize");
  url.searchParams.set("expiration", input.expiration ?? "1day");
  url.searchParams.set("name", "Orbitask import");
  url.searchParams.set("scope", "read");
  url.searchParams.set("response_type", "token");
  url.searchParams.set("key", input.key);
  if (input.returnUrl) url.searchParams.set("return_url", input.returnUrl);
  return url.toString();
}

export const TRELLO_IMPORT_LIMITS = {
  lists: 100,
  labels: 200,
  cards: 2_000,
  members: 200,
  checklistsPerCard: 20,
  itemsPerChecklist: 100,
} as const;

export type TrelloImportList = {
  id: string;
  title: string;
  position: number;
  archived: boolean;
};

export type TrelloImportLabel = {
  id: string;
  name: string;
  color: string;
};

export type TrelloImportChecklistItem = {
  content: string;
  done: boolean;
};

export type TrelloImportChecklist = {
  title: string;
  items: TrelloImportChecklistItem[];
};

export type TrelloImportAttachment = {
  id: string;
  name: string;
  mimeType: string | null;
  url: string;
  previewUrl: string | null;
};

export type TrelloApiAuth = { key: string; token: string };

/**
 * Convert a Trello attachment/preview URL into the API download URL.
 * Non-Trello URLs are rejected so credentials can never be sent to an
 * arbitrary host.
 */
export function trelloApiDownloadUrl(rawUrl: string) {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  if (
    parsed.protocol !== "https:" ||
    !["trello.com", "www.trello.com", "api.trello.com"].includes(
      parsed.hostname,
    ) ||
    !parsed.pathname.startsWith("/1/")
  ) {
    return null;
  }
  return new URL(`https://api.trello.com${parsed.pathname}`);
}

/** Trello expects OAuth 1.0a credentials in this header form. */
export function trelloOAuthHeader(auth: TrelloApiAuth) {
  return `OAuth oauth_consumer_key="${auth.key}", oauth_token="${auth.token}"`;
}

export type TrelloImportCard = {
  id: string;
  title: string;
  description: string;
  listId: string;
  position: number;
  archived: boolean;
  completed: boolean;
  completedAt: string | null;
  dueAt: string | null;
  startAt: string | null;
  labelIds: string[];
  memberIds: string[];
  checklists: TrelloImportChecklist[];
  attachments: TrelloImportAttachment[];
};

export type TrelloImportMember = {
  id: string;
  name: string;
  username: string;
  cardCount: number;
};

export type TrelloBoardSummary = {
  id: string;
  name: string;
  closed: boolean;
  dateLastActivity: string | null;
  url: string | null;
};

export type TrelloAccountSummary = {
  id: string;
  fullName: string;
  username: string;
  avatarUrl: string | null;
};

export type TrelloImportCounts = {
  lists: number;
  archivedLists: number;
  cards: number;
  archivedCards: number;
  labels: number;
  members: number;
  checklists: number;
  attachments: number;
  skippedCards: number;
};

export type TrelloImportData = {
  name: string;
  lists: TrelloImportList[];
  labels: TrelloImportLabel[];
  cards: TrelloImportCard[];
  members: TrelloImportMember[];
  counts: TrelloImportCounts;
};

const TRELLO_LABEL_COLORS: Record<string, string> = {
  green: "#22C55E",
  green_dark: "#15803D",
  green_light: "#86EFAC",
  yellow: "#EAB308",
  yellow_dark: "#A16207",
  yellow_light: "#FDE047",
  orange: "#F97316",
  orange_dark: "#C2410C",
  orange_light: "#FDBA74",
  red: "#EF4444",
  red_dark: "#B91C1C",
  red_light: "#FCA5A5",
  purple: "#A855F7",
  purple_dark: "#7E22CE",
  purple_light: "#D8B4FE",
  blue: "#3B82F6",
  blue_dark: "#1D4ED8",
  blue_light: "#93C5FD",
  sky: "#0EA5E9",
  sky_dark: "#0369A1",
  sky_light: "#7DD3FC",
  lime: "#84CC16",
  lime_dark: "#4D7C0F",
  lime_light: "#BEF264",
  pink: "#EC4899",
  pink_dark: "#BE185D",
  pink_light: "#F9A8D4",
  black: "#334155",
};

const TRELLO_COLOR_NAMES: Record<string, string> = {
  green: "Green",
  green_dark: "Dark green",
  green_light: "Light green",
  yellow: "Yellow",
  yellow_dark: "Dark yellow",
  yellow_light: "Light yellow",
  orange: "Orange",
  orange_dark: "Dark orange",
  orange_light: "Light orange",
  red: "Red",
  red_dark: "Dark red",
  red_light: "Light red",
  purple: "Purple",
  purple_dark: "Dark purple",
  purple_light: "Light purple",
  blue: "Blue",
  blue_dark: "Dark blue",
  blue_light: "Light blue",
  sky: "Sky",
  sky_dark: "Dark sky",
  sky_light: "Light sky",
  lime: "Lime",
  lime_dark: "Dark lime",
  lime_light: "Light lime",
  pink: "Pink",
  pink_dark: "Dark pink",
  pink_light: "Light pink",
  black: "Black",
};

const FALLBACK_LABEL_COLOR = "#64748B";
const DONE_WORDS = new Set([
  "done",
  "complete",
  "completed",
  "finish",
  "finished",
  "shipped",
  "released",
  "resolved",
  "closed",
  "won",
  "success",
  "live",
  "delivered",
  "approved",
  "merged",
  "deployed",
]);
const ISSUE_WORDS = new Set([
  "issue",
  "issues",
  "bug",
  "bugs",
  "blocked",
  "blocker",
  "blockers",
  "problem",
  "problems",
  "incident",
  "incidents",
  "defect",
  "defects",
]);
const ERROR_WORDS = new Set([
  "error",
  "errors",
  "failed",
  "failure",
  "failures",
]);

/** Map a Trello label color name (green_dark, sky, …) to an Orbitask hex. */
export function trelloLabelColor(color: unknown) {
  const name = typeof color === "string" ? color.toLowerCase() : "";
  return TRELLO_LABEL_COLORS[name] ?? FALLBACK_LABEL_COLOR;
}

/** Classify a Trello list name for workflow roles. Only the first match wins. */
export function trelloListRole(
  title: string,
): "done" | "issue" | "error" | null {
  const words = title
    .toLowerCase()
    .replace(/[^a-z]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.some((word) => DONE_WORDS.has(word))) return "done";
  if (words.some((word) => ERROR_WORDS.has(word))) return "error";
  if (words.some((word) => ISSUE_WORDS.has(word))) return "issue";
  return null;
}

export function trelloDoneListId(
  lists: Array<{ id: string; title: string; archived: boolean }>,
) {
  return (
    lists.find(
      (list) => !list.archived && trelloListRole(list.title) === "done",
    )?.id ?? null
  );
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown) {
  return typeof value === "string" ? value : "";
}

function asNumber(value: unknown, fallback: number) {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : fallback;
}

function asStringArray(value: unknown) {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === "string")
    : [];
}

function oneLine(value: unknown, fallback: string, max: number) {
  const text = asString(value).replace(/\s+/g, " ").trim();
  return clip(text || fallback, max);
}

function description(value: unknown, max: number) {
  const text = asString(value).trim();
  return clip(text, max);
}

function clip(value: string, max: number) {
  if (value.length <= max) return value;
  return `${value.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
}

function isoOrNull(value: unknown) {
  if (typeof value !== "string") return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

/**
 * Normalize a Trello board export. Throws a readable error for files that are
 * not board exports or that exceed the import limits.
 */
export function parseTrelloBoard(raw: unknown): TrelloImportData {
  const board = asRecord(raw);
  if (!board) {
    throw new Error("This file does not contain a Trello board.");
  }

  const rawLists = Array.isArray(board.lists) ? board.lists : null;
  const rawCards = Array.isArray(board.cards) ? board.cards : null;
  if (!rawLists || !rawCards) {
    throw new Error(
      "This JSON doesn’t look like a Trello board export. In Trello, open Menu → Print, export and share → Export as JSON.",
    );
  }
  if (rawLists.length > TRELLO_IMPORT_LIMITS.lists) {
    throw new Error(
      `This board has more than ${TRELLO_IMPORT_LIMITS.lists} lists. Archive a few lists and try again.`,
    );
  }
  if (rawCards.length > TRELLO_IMPORT_LIMITS.cards) {
    throw new Error(
      `This board has more than ${TRELLO_IMPORT_LIMITS.cards.toLocaleString()} cards. Split it into smaller boards and try again.`,
    );
  }

  const lists = parseLists(rawLists);
  const listById = new Map(lists.map((list) => [list.id, list]));
  const doneListId = trelloDoneListId(lists);
  const labels = parseLabels(board.labels);
  const labelIds = new Set(labels.map((label) => label.id));
  const rawChecklists = Array.isArray(board.checklists) ? board.checklists : [];

  const cards: TrelloImportCard[] = [];
  const memberCardCounts = new Map<string, number>();
  const seenCardIds = new Set<string>();
  let skippedCards = 0;
  let attachmentCount = 0;
  let checklistCount = 0;

  rawCards.forEach((entry, index) => {
    const card = asRecord(entry);
    if (!card) {
      skippedCards += 1;
      return;
    }
    const listId = asString(card.idList);
    const list = listById.get(listId);
    if (!list) {
      skippedCards += 1;
      return;
    }

    let id = asString(card.id) || `trello-card-${index + 1}`;
    while (seenCardIds.has(id)) id = `${id}-${index + 1}`;
    seenCardIds.add(id);

    const completedAt = isoOrNull(card.dateCompleted);
    const completed =
      card.dueComplete === true ||
      card.dateCompleted != null ||
      list.id === doneListId;

    const checklists = parseCardChecklists(rawChecklists, id);
    checklistCount += checklists.length;
    const attachments = parseCardAttachments(card.attachments, index);

    const memberIds = asStringArray(card.idMembers);
    for (const memberId of memberIds) {
      memberCardCounts.set(
        memberId,
        (memberCardCounts.get(memberId) ?? 0) + 1,
      );
    }

    if (Array.isArray(card.attachments)) {
      attachmentCount += card.attachments.length;
    }

    cards.push({
      id,
      title: oneLine(card.name, "Untitled card", 250),
      description: description(card.desc, 10_000),
      listId,
      position: asNumber(card.pos, index),
      archived: card.closed === true || list.archived,
      completed,
      completedAt,
      dueAt: isoOrNull(card.due),
      startAt: isoOrNull(card.start),
      labelIds: asStringArray(card.idLabels).filter((labelId) =>
        labelIds.has(labelId),
      ),
      memberIds,
      checklists,
      attachments,
    });
  });

  const members = parseMembers(board.members, memberCardCounts);

  return {
    name: oneLine(board.name, "Imported Trello board", 80),
    lists,
    labels,
    cards,
    members,
    counts: {
      lists: lists.filter((list) => !list.archived).length,
      archivedLists: lists.filter((list) => list.archived).length,
      cards: cards.filter((card) => !card.archived).length,
      archivedCards: cards.filter((card) => card.archived).length,
      labels: labels.length,
      members: members.length,
      checklists: checklistCount,
      attachments: attachmentCount,
      skippedCards,
    },
  };
}

function parseLists(rawLists: unknown[]) {
  const lists: TrelloImportList[] = [];
  const seen = new Set<string>();
  rawLists.forEach((entry, index) => {
    const list = asRecord(entry);
    if (!list) return;
    let id = asString(list.id) || `trello-list-${index + 1}`;
    while (seen.has(id)) id = `${id}-${index + 1}`;
    seen.add(id);
    lists.push({
      id,
      title: oneLine(list.name, "Untitled list", 80),
      position: asNumber(list.pos, index),
      archived: list.closed === true,
    });
  });
  return lists.sort((a, b) => a.position - b.position);
}

function parseLabels(rawLabels: unknown) {
  const source = Array.isArray(rawLabels) ? rawLabels : [];
  const labels: TrelloImportLabel[] = [];
  const seen = new Set<string>();
  source.forEach((entry, index) => {
    const label = asRecord(entry);
    if (!label) return;
    let id = asString(label.id) || `trello-label-${index + 1}`;
    while (seen.has(id)) id = `${id}-${index + 1}`;
    seen.add(id);
    const colorName = asString(label.color).toLowerCase();
    labels.push({
      id,
      name: oneLine(
        label.name,
        TRELLO_COLOR_NAMES[colorName] ?? "Label",
        40,
      ),
      color: trelloLabelColor(colorName),
    });
    if (labels.length >= TRELLO_IMPORT_LIMITS.labels) return;
  });
  return labels;
}

function parseMembers(
  rawMembers: unknown,
  cardCounts: Map<string, number>,
): TrelloImportMember[] {
  const source = Array.isArray(rawMembers) ? rawMembers : [];
  const members = new Map<string, TrelloImportMember>();

  source.forEach((entry, index) => {
    const member = asRecord(entry);
    if (!member) return;
    const id = asString(member.id) || `trello-member-${index + 1}`;
    if (members.has(id) || members.size >= TRELLO_IMPORT_LIMITS.members) {
      return;
    }
    const username = asString(member.username).trim();
    members.set(id, {
      id,
      name: oneLine(
        member.fullName || member.name,
        username || "Trello member",
        80,
      ),
      username,
      cardCount: cardCounts.get(id) ?? 0,
    });
  });

  // Keep any card assignee that the members list left out, so the mapping UI
  // can still explain where those cards came from.
  for (const [id, count] of cardCounts) {
    if (members.has(id) || members.size >= TRELLO_IMPORT_LIMITS.members) {
      continue;
    }
    members.set(id, {
      id,
      name: "Trello member",
      username: "",
      cardCount: count,
    });
  }

  return [...members.values()].sort(
    (a, b) => b.cardCount - a.cardCount || a.name.localeCompare(b.name),
  );
}

const IMAGE_EXTENSION = /\.(png|jpe?g|webp|gif)(?:[?#]|$)/i;

function parseCardAttachments(
  rawAttachments: unknown,
  cardIndex: number,
): TrelloImportAttachment[] {
  if (!Array.isArray(rawAttachments)) return [];
  const attachments: TrelloImportAttachment[] = [];

  for (const [index, entry] of rawAttachments.entries()) {
    const attachment = asRecord(entry);
    if (!attachment) continue;
    const url = asString(attachment.url);
    if (!/^https?:\/\//i.test(url)) continue;
    const name = oneLine(attachment.name || attachment.fileName, "image", 200);
    const mimeType = asString(attachment.mimeType).trim() || null;
    const rawPreviews = Array.isArray(attachment.previews)
      ? attachment.previews
      : [];
    const previews = rawPreviews
      .map(asRecord)
      .filter((preview): preview is Record<string, unknown> => Boolean(preview))
      .map((preview) => ({
        url: asString(preview.url),
        width: asNumber(preview.width, 0),
        height: asNumber(preview.height, 0),
      }))
      .filter((preview) => /^https?:\/\//i.test(preview.url));
    const isImage =
      mimeType?.startsWith("image/") ||
      IMAGE_EXTENSION.test(name) ||
      IMAGE_EXTENSION.test(url) ||
      previews.length > 0;
    if (!isImage) continue;

    const bestPreview =
      previews
        .filter((preview) => Math.max(preview.width, preview.height) >= 500)
        .sort(
          (a, b) =>
            Math.max(a.width, a.height) - Math.max(b.width, b.height),
        )[0] ?? previews[0];

    attachments.push({
      id: asString(attachment.id) || `attachment-${cardIndex}-${index}`,
      name,
      mimeType,
      url,
      previewUrl: bestPreview?.url ?? null,
    });
    if (attachments.length >= 10) break;
  }

  return attachments;
}

function parseCardChecklists(rawChecklists: unknown[], cardId: string) {
  const checklists: TrelloImportChecklist[] = [];
  for (const entry of rawChecklists) {
    const checklist = asRecord(entry);
    if (!checklist || asString(checklist.idCard) !== cardId) continue;

    const items: TrelloImportChecklistItem[] = [];
    const rawItems = Array.isArray(checklist.checkItems)
      ? checklist.checkItems
      : [];
    const sortedItems = [...rawItems].sort(
      (a, b) =>
        asNumber(asRecord(a)?.pos, 0) - asNumber(asRecord(b)?.pos, 0),
    );
    for (const itemEntry of sortedItems) {
      const item = asRecord(itemEntry);
      if (!item) continue;
      items.push({
        content: oneLine(item.name, "Checklist item", 300),
        done: item.state === "complete",
      });
      if (items.length >= TRELLO_IMPORT_LIMITS.itemsPerChecklist) break;
    }

    checklists.push({
      title: oneLine(checklist.name, "Checklist", 120),
      items,
    });
    if (checklists.length >= TRELLO_IMPORT_LIMITS.checklistsPerCard) break;
  }
  return checklists;
}
