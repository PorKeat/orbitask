import { describe, expect, it } from "vitest";

import {
  normalizeTelegramAlertConfig,
  normalizeTelegramEvents,
  parseTelegramTopicLink,
  TELEGRAM_ESSENTIAL_EVENTS,
  TELEGRAM_EVENT_VALUES,
  telegramAlertPreset,
  telegramQuietHoursRetryAt,
  telegramTopicLabel,
} from "@/lib/telegram-shared";

describe("Telegram event helpers", () => {
  it("normalizes event selections", () => {
    expect(
      normalizeTelegramEvents(["card.moved", "card.moved", "unknown"]),
    ).toEqual(["card.moved"]);
    expect(normalizeTelegramEvents(null)).toEqual([
      "card.created",
      "card.moved",
      "card.completed",
      "comment.created",
    ]);
  });
});

describe("Telegram topic links", () => {
  it("parses private topic and message links", () => {
    expect(parseTelegramTopicLink("https://t.me/c/1234567890/42")).toEqual({
      ok: true,
      threadId: 42,
      chatInternalId: "1234567890",
    });
    expect(
      parseTelegramTopicLink("https://t.me/c/1234567890/42/900?single"),
    ).toEqual({
      ok: true,
      threadId: 42,
      chatInternalId: "1234567890",
    });
    expect(
      parseTelegramTopicLink("https://t.me/c/1234567890/900?thread=42"),
    ).toEqual({
      ok: true,
      threadId: 42,
      chatInternalId: "1234567890",
    });
  });

  it("parses public topic links", () => {
    expect(parseTelegramTopicLink("t.me/teamchat/15/800")).toEqual({
      ok: true,
      threadId: 15,
      chatUsername: "teamchat",
    });
    expect(parseTelegramTopicLink("https://t.me/teamchat/15")).toEqual({
      ok: true,
      threadId: 15,
      chatUsername: "teamchat",
    });
  });

  it("accepts numeric topic IDs and rejects unrelated links", () => {
    expect(parseTelegramTopicLink("77")).toEqual({ ok: true, threadId: 77 });
    expect(parseTelegramTopicLink("https://example.com/c/1/2").ok).toBe(false);
    expect(parseTelegramTopicLink("https://t.me/c/123").ok).toBe(false);
    expect(parseTelegramTopicLink("").ok).toBe(false);
  });

  it("labels topics with a readable fallback", () => {
    expect(telegramTopicLabel("Orbitask", 12)).toBe("Orbitask");
    expect(telegramTopicLabel(null, 12)).toBe("Topic 12");
    expect(telegramTopicLabel("Anything", null)).toBe("General topic");
  });
});

describe("Telegram alert settings helpers", () => {
  it("normalizes alert config safely", () => {
    const normalized = normalizeTelegramAlertConfig({
      minPriority: "HIGH",
      format: "COMPACT",
      excludedBoardIds: ["b1", "b1", ""],
      quietHours: { enabled: true, start: "23:00", end: "06:00", timezone: "UTC" },
    });
    expect(normalized.minPriority).toBe("HIGH");
    expect(normalized.format).toBe("COMPACT");
    expect(normalized.excludedBoardIds).toEqual(["b1"]);
    expect(normalized.quietHours).toEqual({
      enabled: true,
      start: "23:00",
      end: "06:00",
      timezone: "UTC",
    });
  });

  it("computes quiet-hours retry times", () => {
    const config = normalizeTelegramAlertConfig({
      quietHours: { enabled: true, start: "22:00", end: "07:00", timezone: "UTC" },
    });
    expect(
      telegramQuietHoursRetryAt(config, new Date("2026-01-01T12:00:00Z")),
    ).toBeNull();
    const retry = telegramQuietHoursRetryAt(
      config,
      new Date("2026-01-01T23:00:00Z"),
    );
    expect(retry?.toISOString()).toBe("2026-01-02T07:00:00.000Z");
  });

  it("detects alert presets", () => {
    expect(telegramAlertPreset([...TELEGRAM_EVENT_VALUES])).toBe("all");
    expect(telegramAlertPreset([...TELEGRAM_ESSENTIAL_EVENTS])).toBe(
      "essentials",
    );
    expect(telegramAlertPreset(["card.created"])).toBe("custom");
  });
});
