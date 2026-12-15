export const TELEGRAM_EVENT_OPTIONS = [
  {
    value: "card.created",
    label: "New cards",
    description: "When someone creates a card.",
  },
  {
    value: "card.assigned",
    label: "Task assignments",
    description: "When someone is assigned to or unassigned from a card.",
  },
  {
    value: "card.moved",
    label: "Card moves",
    description: "When a card moves between lists or flow statuses.",
  },
  {
    value: "card.completed",
    label: "Completed cards",
    description: "When a card is completed or reopened, including Done flow steps.",
  },
  {
    value: "comment.created",
    label: "New comments",
    description: "When someone comments on a card.",
  },
  {
    value: "card.archived",
    label: "Archived cards",
    description: "When a card is archived, deleted, or restored.",
  },
] as const;

export type TelegramEventType = (typeof TELEGRAM_EVENT_OPTIONS)[number]["value"];

export const TELEGRAM_EVENT_VALUES: TelegramEventType[] =
  TELEGRAM_EVENT_OPTIONS.map((option) => option.value);

export const TELEGRAM_PRIORITY_LABELS: Record<string, string> = {
  NONE: "No priority",
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
  URGENT: "Urgent",
};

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

export type TelegramAlertPriority =
  | "ANY"
  | "LOW"
  | "MEDIUM"
  | "HIGH"
  | "URGENT";

export type TelegramAlertFormat = "COMPACT" | "DETAILED";

export type TelegramAlertMoveMode = "ALL" | "SELECTED";

export type TelegramAlertTargetOption = {
  id: string;
  label: string;
  kind: "list" | "status";
  color: string;
  role: "normal" | "done" | "issue" | "error";
};

export type TelegramAlertBoardOption = {
  id: string;
  name: string;
  targets: TelegramAlertTargetOption[];
};

export type TelegramAlertConfig = {
  excludedBoardIds: string[];
  minPriority: TelegramAlertPriority;
  moveAlertMode: TelegramAlertMoveMode;
  moveAlertTargets: string[];
  includeActor: boolean;
  includeMeta: boolean;
  includeComment: boolean;
  includeLinks: boolean;
  format: TelegramAlertFormat;
  quietHours: {
    enabled: boolean;
    start: string;
    end: string;
    timezone: string;
  };
};

export const DEFAULT_TELEGRAM_EVENTS: TelegramEventType[] = [
  "card.created",
  "card.assigned",
  "card.moved",
  "card.completed",
  "comment.created",
];

export const TELEGRAM_ESSENTIAL_EVENTS: TelegramEventType[] = [
  "card.created",
  "card.assigned",
  "card.completed",
  "comment.created",
];

export const DEFAULT_TELEGRAM_ALERT_CONFIG: TelegramAlertConfig = {
  excludedBoardIds: [],
  minPriority: "ANY",
  moveAlertMode: "ALL",
  moveAlertTargets: [],
  includeActor: true,
  includeMeta: true,
  includeComment: true,
  includeLinks: true,
  format: "DETAILED",
  quietHours: {
    enabled: false,
    start: "22:00",
    end: "07:00",
    timezone: "UTC",
  },
};

export const TELEGRAM_ALERT_PRIORITY_OPTIONS: Array<{
  value: TelegramAlertPriority;
  label: string;
  description: string;
}> = [
  { value: "ANY", label: "Any priority", description: "Send every card alert." },
  {
    value: "LOW",
    label: "Low or higher",
    description: "Skip cards with no priority.",
  },
  {
    value: "MEDIUM",
    label: "Medium or higher",
    description: "Skip low and unprioritized cards.",
  },
  {
    value: "HIGH",
    label: "High or higher",
    description: "Only high and urgent cards.",
  },
  {
    value: "URGENT",
    label: "Urgent only",
    description: "Only urgent cards.",
  },
];

export function telegramPriorityRank(priority: string | null | undefined) {
  switch (priority) {
    case "LOW":
      return 1;
    case "MEDIUM":
      return 2;
    case "HIGH":
      return 3;
    case "URGENT":
      return 4;
    default:
      return 0;
  }
}

export function isValidTelegramTimeZone(value: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value }).format();
    return true;
  } catch {
    return false;
  }
}

export function isValidTelegramTime(value: string) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function normalizeTelegramAlertConfig(
  input: unknown,
): TelegramAlertConfig {
  const source =
    input && typeof input === "object"
      ? (input as Record<string, unknown>)
      : {};
  const quietSource =
    source.quietHours && typeof source.quietHours === "object"
      ? (source.quietHours as Record<string, unknown>)
      : {};
  const priorities = new Set(["ANY", "LOW", "MEDIUM", "HIGH", "URGENT"]);
  const minPriority = priorities.has(String(source.minPriority))
    ? (source.minPriority as TelegramAlertPriority)
    : DEFAULT_TELEGRAM_ALERT_CONFIG.minPriority;
  const excludedBoardIds = Array.isArray(source.excludedBoardIds)
    ? Array.from(
        new Set(
          source.excludedBoardIds.filter(
            (value): value is string =>
              typeof value === "string" && value.length > 0,
          ),
        ),
      ).slice(0, 200)
    : [];

  const timezoneValue =
    typeof quietSource.timezone === "string" &&
    isValidTelegramTimeZone(quietSource.timezone)
      ? quietSource.timezone
      : DEFAULT_TELEGRAM_ALERT_CONFIG.quietHours.timezone;
  const start =
    typeof quietSource.start === "string" &&
    isValidTelegramTime(quietSource.start)
      ? quietSource.start
      : DEFAULT_TELEGRAM_ALERT_CONFIG.quietHours.start;
  const end =
    typeof quietSource.end === "string" && isValidTelegramTime(quietSource.end)
      ? quietSource.end
      : DEFAULT_TELEGRAM_ALERT_CONFIG.quietHours.end;

  const moveAlertTargets = Array.isArray(source.moveAlertTargets)
    ? Array.from(
        new Set(
          source.moveAlertTargets.filter(
            (value): value is string =>
              typeof value === "string" && value.length > 0,
          ),
        ),
      ).slice(0, 500)
    : [];
  const moveAlertMode: TelegramAlertMoveMode =
    source.moveAlertMode === "SELECTED" ? "SELECTED" : "ALL";

  return {
    excludedBoardIds,
    minPriority,
    moveAlertMode,
    moveAlertTargets,
    includeActor:
      typeof source.includeActor === "boolean"
        ? source.includeActor
        : DEFAULT_TELEGRAM_ALERT_CONFIG.includeActor,
    includeMeta:
      typeof source.includeMeta === "boolean"
        ? source.includeMeta
        : DEFAULT_TELEGRAM_ALERT_CONFIG.includeMeta,
    includeComment:
      typeof source.includeComment === "boolean"
        ? source.includeComment
        : DEFAULT_TELEGRAM_ALERT_CONFIG.includeComment,
    includeLinks:
      typeof source.includeLinks === "boolean"
        ? source.includeLinks
        : DEFAULT_TELEGRAM_ALERT_CONFIG.includeLinks,
    format:
      source.format === "COMPACT" || source.format === "DETAILED"
        ? source.format
        : DEFAULT_TELEGRAM_ALERT_CONFIG.format,
    quietHours: {
      enabled: Boolean(quietSource.enabled),
      start,
      end,
      timezone: timezoneValue,
    },
  };
}

function telegramZonedSeconds(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  })
    .formatToParts(date)
    .reduce<Record<string, number>>((acc, part) => {
      if (part.type !== "literal") acc[part.type] = Number(part.value);
      return acc;
    }, {});
  return (parts.hour ?? 0) * 3600 + (parts.minute ?? 0) * 60 + (parts.second ?? 0);
}

function telegramTimeToSeconds(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 3600 + minutes * 60;
}

/** Returns null when quiet hours are inactive, or the next allowed send time. */
export function telegramQuietHoursRetryAt(
  config: TelegramAlertConfig,
  now = new Date(),
): Date | null {
  if (!config.quietHours.enabled) return null;
  const { start, end, timezone } = config.quietHours;
  if (start === end || !isValidTelegramTimeZone(timezone)) return null;
  const nowSeconds = telegramZonedSeconds(now, timezone);
  const startSeconds = telegramTimeToSeconds(start);
  const endSeconds = telegramTimeToSeconds(end);
  const active =
    startSeconds < endSeconds
      ? nowSeconds >= startSeconds && nowSeconds < endSeconds
      : nowSeconds >= startSeconds || nowSeconds < endSeconds;
  if (!active) return null;
  let delta = (endSeconds - nowSeconds + 86400) % 86400;
  if (delta <= 0) delta += 86400;
  return new Date(now.getTime() + delta * 1000);
}

export function telegramAlertPreset(
  events: string[],
): "all" | "essentials" | "custom" {
  const set = new Set(events);
  if (
    set.size === TELEGRAM_EVENT_VALUES.length &&
    TELEGRAM_EVENT_VALUES.every((value) => set.has(value))
  ) {
    return "all";
  }
  if (
    set.size === TELEGRAM_ESSENTIAL_EVENTS.length &&
    TELEGRAM_ESSENTIAL_EVENTS.every((value) => set.has(value))
  ) {
    return "essentials";
  }
  return "custom";
}

export function telegramMoveAlertMatches(
  config: TelegramAlertConfig,
  destinationId: string | null | undefined,
) {
  if (config.moveAlertMode === "ALL") return true;
  if (!destinationId) return false;
  return config.moveAlertTargets.includes(destinationId);
}

