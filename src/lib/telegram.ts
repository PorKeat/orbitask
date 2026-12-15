import "server-only";

import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

const DEFAULT_TELEGRAM_API = "https://api.telegram.org";

export function telegramBotToken() {
  return process.env.TELEGRAM_BOT_TOKEN?.trim() || null;
}

export function telegramConfigured() {
  return Boolean(telegramBotToken());
}

export function telegramAppUrl() {
  return (
    process.env.AUTH_URL ??
    process.env.NEXTAUTH_URL ??
    "http://localhost:3000"
  ).replace(/\/$/, "");
}

export function telegramApiBase() {
  return (process.env.TELEGRAM_API_BASE?.trim() || DEFAULT_TELEGRAM_API).replace(
    /\/$/,
    "",
  );
}

export function hashTelegramToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function createTelegramTokenValue() {
  return randomBytes(18).toString("base64url");
}

/**
 * Prefer an explicit TELEGRAM_WEBHOOK_SECRET. If it is omitted, derive a stable
 * secret from AUTH_SECRET so a deployment with only a bot token still gets a
 * verified webhook.
 */
export function telegramWebhookSecret() {
  const configured = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  if (configured) return configured;
  const authSecret = process.env.AUTH_SECRET?.trim();
  if (!authSecret) return null;
  return createHmac("sha256", authSecret)
    .update("telegram-webhook")
    .digest("hex");
}

export function escapeTelegramHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export type TelegramApiResponse<T = unknown> = {
  ok: boolean;
  result?: T;
  description?: string;
  error_code?: number;
  parameters?: { retry_after?: number };
};

export async function telegramApi<T = unknown>(
  method: string,
  payload: Record<string, unknown> = {},
): Promise<TelegramApiResponse<T>> {
  const token = telegramBotToken();
  if (!token) {
    return { ok: false, description: "Telegram is not configured." };
  }

  try {
    const response = await fetch(
      `${telegramApiBase()}/bot${token}/${method}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        cache: "no-store",
        signal: AbortSignal.timeout(12_000),
      },
    );
    const data = (await response.json().catch(() => null)) as
      | TelegramApiResponse<T>
      | null;
    return data ?? { ok: false, description: "Invalid Telegram response." };
  } catch (error) {
    return {
      ok: false,
      description:
        error instanceof Error ? error.message : "Telegram request failed.",
    };
  }
}

export async function createTelegramForumTopic(
  chatId: string,
  name: string,
) {
  return telegramApi<{
    message_thread_id?: number;
    name?: string;
  }>("createForumTopic", { chat_id: chatId, name });
}

export async function sendTelegramMessage(input: {
  chatId: string;
  text: string;
  threadId?: number | null;
  replyMarkup?: Record<string, unknown>;
}) {
  return telegramApi("sendMessage", {
    chat_id: input.chatId,
    text: input.text,
    parse_mode: "HTML",
    disable_web_page_preview: true,
    ...(input.threadId ? { message_thread_id: input.threadId } : {}),
    ...(input.replyMarkup ? { reply_markup: input.replyMarkup } : {}),
  });
}

let cachedUsername: string | null | undefined;
let cachedBotId: number | null | undefined;

export async function getTelegramBotUsername(): Promise<string | null> {
  const configured = process.env.TELEGRAM_BOT_USERNAME?.trim();
  if (configured) return configured.replace(/^@/, "");
  if (cachedUsername !== undefined) return cachedUsername;

  const response = await telegramApi<{ username?: string }>("getMe");
  if (response.ok && response.result?.username) {
    cachedUsername = response.result.username;
    return cachedUsername;
  }
  return null;
}

export async function getTelegramBotId(): Promise<number | null> {
  if (cachedBotId !== undefined) return cachedBotId;
  const response = await telegramApi<{ id?: number; username?: string }>(
    "getMe",
  );
  if (response.ok && response.result?.id) {
    cachedBotId = response.result.id;
    if (response.result.username) {
      cachedUsername = response.result.username;
    }
    return cachedBotId;
  }
  return null;
}

let webhookConfigured = false;

/**
 * Best-effort self-configuration: register the webhook and the private-chat
 * "New card" Mini App menu button. Safe to call on every connect action.
 */
export async function ensureTelegramWebhook() {
  if (!telegramConfigured() || webhookConfigured) return;
  webhookConfigured = true;
  const appUrl = telegramAppUrl();
  const secret = telegramWebhookSecret();

  try {
    const webhook = await telegramApi("setWebhook", {
      url: `${appUrl}/api/telegram/webhook`,
      allowed_updates: ["message", "channel_post", "my_chat_member"],
      ...(secret ? { secret_token: secret } : {}),
    });
    if (!webhook.ok) {
      webhookConfigured = false;
      console.error("Telegram setWebhook failed", webhook.description);
    }

    const menu = await telegramApi("setChatMenuButton", {
      menu_button: {
        type: "web_app",
        text: "New card",
        web_app: { url: `${appUrl}/telegram/app` },
      },
    });
    if (!menu.ok) {
      console.error("Telegram setChatMenuButton failed", menu.description);
    }
  } catch (error) {
    webhookConfigured = false;
    console.error("Could not configure Telegram bot", error);
  }
}

export type TelegramWebAppUser = {
  id: string;
  username?: string;
  firstName?: string;
  lastName?: string;
};

export function verifyTelegramInitData(initData: string):
  | { ok: true; user: TelegramWebAppUser; authDate: number }
  | { ok: false; error: string } {
  const token = telegramBotToken();
  if (!token) return { ok: false, error: "Telegram is not configured." };
  if (!initData) return { ok: false, error: "Missing Telegram init data." };

  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) return { ok: false, error: "Missing Telegram signature." };
  params.delete("hash");

  const entries = Array.from(params.entries()).sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0,
  );
  const dataCheckString = entries
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");

  const secretKey = createHmac("sha256", "WebAppData")
    .update(token)
    .digest();
  const calculated = createHmac("sha256", secretKey)
    .update(dataCheckString)
    .digest("hex");

  const expected = Buffer.from(hash, "hex");
  const actual = Buffer.from(calculated, "hex");
  if (
    expected.length !== actual.length ||
    !timingSafeEqual(expected, actual)
  ) {
    return { ok: false, error: "Invalid Telegram signature." };
  }

  const authDate = Number(params.get("auth_date") ?? 0);
  const maxAgeSeconds = Number(process.env.TELEGRAM_INIT_DATA_MAX_AGE ?? 86_400);
  if (!Number.isFinite(authDate) || authDate <= 0) {
    return { ok: false, error: "Missing Telegram auth date." };
  }
  if (Date.now() / 1000 - authDate > maxAgeSeconds) {
    return { ok: false, error: "Telegram session expired. Reopen the app." };
  }

  try {
    const rawUser = params.get("user");
    if (!rawUser) return { ok: false, error: "Missing Telegram user." };
    const user = JSON.parse(rawUser) as {
      id?: number | string;
      username?: string;
      first_name?: string;
      last_name?: string;
    };
    if (user.id === undefined || user.id === null) {
      return { ok: false, error: "Missing Telegram user." };
    }
    return {
      ok: true,
      authDate: authDate,
      user: {
        id: String(user.id),
        username: user.username,
        firstName: user.first_name,
        lastName: user.last_name,
      },
    };
  } catch {
    return { ok: false, error: "Invalid Telegram user payload." };
  }
}
