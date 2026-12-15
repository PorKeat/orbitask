export const TELEGRAM_EVENT_OPTIONS = [
  {
    value: "card.created",
    label: "New cards",
    description: "When someone creates a card.",
  },
  {
    value: "card.moved",
    label: "Card moves",
    description: "When a card moves between lists.",
  },
  {
    value: "card.completed",
    label: "Completed cards",
    description: "When a card is completed or reopened.",
  },
  {
    value: "comment.created",
    label: "New comments",
    description: "When someone comments on a card.",
  },
] as const;

export type TelegramEventType = (typeof TELEGRAM_EVENT_OPTIONS)[number]["value"];

export const TELEGRAM_EVENT_VALUES: TelegramEventType[] =
  TELEGRAM_EVENT_OPTIONS.map((option) => option.value);

export const DEFAULT_TELEGRAM_EVENTS: TelegramEventType[] = [
  "card.created",
  "card.moved",
  "card.completed",
  "comment.created",
];

export const TELEGRAM_PRIORITY_LABELS: Record<string, string> = {
  NONE: "No priority",
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
  URGENT: "Urgent",
};

export const TELEGRAM_TEMPLATE_PLACEHOLDERS = ["{title}", "{description}"] as const;

export function normalizeTelegramEvents(events: unknown): TelegramEventType[] {
  if (!Array.isArray(events)) return [...DEFAULT_TELEGRAM_EVENTS];
  const allowed = new Set<string>(TELEGRAM_EVENT_VALUES);
  const normalized = Array.from(
    new Set(events.filter((value): value is string => typeof value === "string")),
  ).filter((value): value is TelegramEventType => allowed.has(value));
  return normalized;
}

export function telegramEventLabel(eventType: string) {
  return (
    TELEGRAM_EVENT_OPTIONS.find((option) => option.value === eventType)?.label ??
    "Board activity"
  );
}

export function validateTelegramPattern(
  pattern: string | null | undefined,
  allowed: Array<"title" | "description">,
): string | null {
  if (!pattern || !pattern.trim()) return null;
  const matches = pattern.match(/\{[^}]*\}/g) ?? [];
  for (const token of matches) {
    if (
      (token === "{title}" && allowed.includes("title")) ||
      (token === "{description}" && allowed.includes("description"))
    ) {
      continue;
    }
    return `Unknown placeholder ${token}. Use ${allowed.map((name) => `{${name}}`).join(" or ")}.`;
  }
  return null;
}

export function applyTelegramTitlePattern(
  pattern: string | null | undefined,
  title: string,
) {
  const base = pattern?.trim() ? pattern : "{title}";
  return base.replaceAll("{title}", title);
}

export function applyTelegramDescriptionPattern(
  pattern: string | null | undefined,
  description: string,
) {
  if (!pattern?.trim()) return description;
  if (!pattern.includes("{description}")) {
    return description.trim() ? description : pattern;
  }
  return pattern.replaceAll("{description}", description);
}

export function telegramPriorityLabel(priority: string | null | undefined) {
  return TELEGRAM_PRIORITY_LABELS[priority ?? "NONE"] ?? "No priority";
}

export function telegramTopicLabel(
  topicName: string | null | undefined,
  threadId: number | null | undefined,
) {
  if (!threadId) return "General topic";
  return topicName?.trim() || `Topic ${threadId}`;
}

export type ParsedTelegramTopicLink =
  | {
      ok: true;
      threadId: number;
      chatInternalId?: string;
      chatUsername?: string;
    }
  | { ok: false; error: string };

/**
 * Parse a Telegram topic link or numeric topic ID.
 * Topic links use the same syntax as message links: the topic ID is the
 * service message ID that created the topic. Private links look like
 * https://t.me/c/<chat>/<thread>/<message> (or ?thread=<thread>), public links
 * like https://t.me/<username>/<thread>/<message>.
 */
export function parseTelegramTopicLink(input: string): ParsedTelegramTopicLink {
  const value = input.trim();
  if (!value) {
    return { ok: false, error: "Paste a Telegram topic link or topic ID." };
  }

  if (/^\d+$/.test(value)) {
    const threadId = Number(value);
    if (!Number.isSafeInteger(threadId) || threadId <= 0) {
      return { ok: false, error: "Enter a valid topic ID." };
    }
    return { ok: true, threadId };
  }

  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
  } catch {
    return { ok: false, error: "That doesn't look like a Telegram topic link." };
  }

  const hostname = url.hostname.toLowerCase().replace(/^www\./, "");
  if (!["t.me", "telegram.me", "telegram.dog"].includes(hostname)) {
    return { ok: false, error: "Use a t.me topic link from Telegram." };
  }

  const segments = url.pathname
    .split("/")
    .map((part) => part.trim())
    .filter(Boolean);
  if (segments.length < 2) {
    return { ok: false, error: "That link doesn't point to a topic." };
  }

  const queryThread = url.searchParams.get("thread");
  const queryThreadId =
    queryThread && /^\d+$/.test(queryThread) ? Number(queryThread) : null;

  const pickThreadId = (numericParts: string[]) => {
    if (queryThreadId) return queryThreadId;
    const first = numericParts.find((part) => /^\d+$/.test(part));
    if (!first) return null;
    const parsed = Number(first);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
  };

  if (segments[0] === "c") {
    const internalId = segments[1];
    if (!/^\d+$/.test(internalId)) {
      return { ok: false, error: "That private Telegram link is incomplete." };
    }
    const threadId = pickThreadId(segments.slice(2));
    if (!threadId) {
      return {
        ok: false,
        error: "Open a topic in Telegram and copy a link to it or one of its messages.",
      };
    }
    return { ok: true, threadId, chatInternalId: internalId };
  }

  const username = segments[0];
  if (
    !/^[a-zA-Z][a-zA-Z0-9_]{3,}$/.test(username) ||
    ["joinchat", "share", "addstickers", "addemoji", "proxy", "socks"].includes(
      username.toLowerCase(),
    )
  ) {
    return { ok: false, error: "Use a topic link from your group or channel." };
  }
  const threadId = pickThreadId(segments.slice(1));
  if (!threadId) {
    return {
      ok: false,
      error: "Open a topic in Telegram and copy a link to it or one of its messages.",
    };
  }
  return { ok: true, threadId, chatUsername: username };
}

export function telegramChatIdWithoutPrefix(chatId: string) {
  return chatId.startsWith("-100") ? chatId.slice(4) : chatId;
}
