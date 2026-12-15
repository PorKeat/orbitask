import { createHmac } from "node:crypto";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { verifyTelegramInitData } from "@/lib/telegram";
import {
  applyTelegramDescriptionPattern,
  applyTelegramTitlePattern,
  normalizeTelegramEvents,
  parseTelegramTopicLink,
  telegramTopicLabel,
  validateTelegramPattern,
} from "@/lib/telegram-shared";

const BOT_TOKEN = "123456:test-bot-token";

function signInitData(
  token: string,
  user: Record<string, unknown>,
  authDate = Math.floor(Date.now() / 1000),
) {
  const params = new URLSearchParams({
    auth_date: String(authDate),
    query_id: "AAHdF6IQAAAAAN0XohDhrOrc",
    user: JSON.stringify(user),
  });
  const dataCheckString = Array.from(params.entries())
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
  const secret = createHmac("sha256", "WebAppData").update(token).digest();
  const hash = createHmac("sha256", secret)
    .update(dataCheckString)
    .digest("hex");
  params.set("hash", hash);
  return params.toString();
}

describe("Telegram Mini App initData", () => {
  beforeEach(() => {
    process.env.TELEGRAM_BOT_TOKEN = BOT_TOKEN;
  });

  afterEach(() => {
    delete process.env.TELEGRAM_BOT_TOKEN;
  });

  it("accepts a valid Telegram signature", () => {
    const initData = signInitData(BOT_TOKEN, {
      id: 42,
      first_name: "Alice",
      username: "alice",
    });
    const result = verifyTelegramInitData(initData);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.user.id).toBe("42");
      expect(result.user.username).toBe("alice");
    }
  });

  it("rejects tampered data", () => {
    const initData = signInitData(BOT_TOKEN, { id: 42 });
    const tampered = initData.replace("42", "43");
    const result = verifyTelegramInitData(tampered);
    expect(result.ok).toBe(false);
  });

  it("rejects expired init data", () => {
    const initData = signInitData(
      BOT_TOKEN,
      { id: 42 },
      Math.floor(Date.now() / 1000) - 60 * 60 * 48,
    );
    const result = verifyTelegramInitData(initData);
    expect(result.ok).toBe(false);
  });

  it("rejects a token signed with a different bot token", () => {
    const initData = signInitData("999:other-bot", { id: 42 });
    const result = verifyTelegramInitData(initData);
    expect(result.ok).toBe(false);
  });
});

describe("Telegram template helpers", () => {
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

  it("validates placeholders per template kind", () => {
    expect(validateTelegramPattern("[Bug] {title}", ["title"])).toBeNull();
    expect(
      validateTelegramPattern("[Bug] {title} {description}", ["title"]),
    ).toContain("{description}");
    expect(
      validateTelegramPattern("Reported via Telegram\n{description}", [
        "description",
      ]),
    ).toBeNull();
  });

  it("applies title and description patterns", () => {
    expect(applyTelegramTitlePattern("[Bug] {title}", "Login fails")).toBe(
      "[Bug] Login fails",
    );
    expect(
      applyTelegramDescriptionPattern(
        "Reported via Telegram\n\n{description}",
        "Safari only",
      ),
    ).toBe("Reported via Telegram\n\nSafari only");
    expect(applyTelegramDescriptionPattern(null, "Safari only")).toBe(
      "Safari only",
    );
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
