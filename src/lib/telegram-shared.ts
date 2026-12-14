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
