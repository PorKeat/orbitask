import "dotenv/config";

import { createServer } from "node:http";

import { prisma } from "../../src/lib/db";
import {
  normalizeTelegramAlertConfig,
  telegramQuietHoursRetryAt,
} from "../../src/lib/telegram-shared";

const driver = (process.env.EMAIL_DRIVER ?? "log").toLowerCase();
const resendKey = process.env.RESEND_API_KEY?.trim();
const from = process.env.EMAIL_FROM?.trim();
const intervalMs = Number(process.env.EMAIL_WORKER_INTERVAL_MS ?? 5000);
const healthPort = Number(process.env.WORKER_HEALTH_PORT ?? 3002);
const telegramToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
const telegramBase = (
  process.env.TELEGRAM_API_BASE?.trim() || "https://api.telegram.org"
).replace(/\/$/, "");

if (driver === "resend" && (!resendKey || !from)) {
  console.error("RESEND_API_KEY and EMAIL_FROM are required for resend.");
  process.exit(1);
}
if (driver !== "log" && driver !== "resend") {
  console.error(`Unknown EMAIL_DRIVER: ${driver}`);
  process.exit(1);
}

async function sendWithResend(row: {
  id: string;
  recipient: string;
  subject: string;
  text: string;
  html: string;
}) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": row.id,
    },
    body: JSON.stringify({
      from,
      to: [row.recipient],
      subject: row.subject,
      text: row.text,
      html: row.html,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`Resend ${response.status}: ${body.slice(0, 300)}`);
  }
}

let running = false;
let shuttingDown = false;
let workerTimer: ReturnType<typeof setInterval> | null = null;
let activeCycle: Promise<void> = Promise.resolve();

async function processOutbox() {
  if (running) return;
  running = true;
  try {
    const pending = await prisma.emailOutbox.findMany({
      where: { status: "PENDING", scheduledAt: { lte: new Date() } },
      orderBy: { scheduledAt: "asc" },
      take: 20,
      select: {
        id: true,
        recipient: true,
        subject: true,
        text: true,
        html: true,
        attempts: true,
        notificationId: true,
      },
    });

    for (const row of pending) {
      if (shuttingDown) break;
      const claimed = await prisma.emailOutbox.updateMany({
        where: { id: row.id, status: "PENDING" },
        data: { status: "SENDING", scheduledAt: new Date() },
      });
      if (claimed.count !== 1) continue;

      try {
        if (driver === "log") {
          console.info(`[email:log] to=${row.recipient} subject=${row.subject}`);
        } else if (driver === "resend") {
          await sendWithResend(row);
        } else {
          throw new Error(`Unknown EMAIL_DRIVER: ${driver}`);
        }

        await prisma.$transaction([
          prisma.emailOutbox.update({
            where: { id: row.id },
            data: { status: "SENT", sentAt: new Date(), lastError: null },
          }),
          ...(row.notificationId
            ? [
                prisma.notification.update({
                  where: { id: row.notificationId },
                  data: { emailedAt: new Date() },
                }),
              ]
            : []),
        ]);
      } catch (error) {
        const attempts = row.attempts + 1;
        const retryInMs = Math.min(300_000, 2 ** attempts * 1000);
        await prisma.emailOutbox.update({
          where: { id: row.id },
          data: {
            status: attempts >= 5 ? "FAILED" : "PENDING",
            attempts,
            lastError:
              error instanceof Error
                ? error.message.slice(0, 500)
                : "Unknown email error",
            scheduledAt: new Date(Date.now() + retryInMs),
          },
        });
        console.error("Email delivery failed", row.id, error);
      }
    }
  } catch (error) {
    console.error("Email worker cycle failed", error);
  } finally {
    running = false;
  }
}

let telegramRunning = false;

async function sendTelegramOutboxRow(row: {
  text: string;
  replyMarkup: unknown;
  connection: {
    chatId: string;
    messageThreadId: number | null;
    isActive: boolean;
  };
}) {
  if (!telegramToken) throw new Error("Telegram bot token is not configured.");
  if (!row.connection.isActive) {
    throw Object.assign(new Error("Telegram connection is paused."), {
      permanent: true,
    });
  }

  const response = await fetch(
    `${telegramBase}/bot${telegramToken}/sendMessage`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: row.connection.chatId,
        text: row.text,
        parse_mode: "HTML",
        disable_web_page_preview: true,
        ...(row.connection.messageThreadId
          ? { message_thread_id: row.connection.messageThreadId }
          : {}),
        ...(row.replyMarkup ? { reply_markup: row.replyMarkup } : {}),
      }),
      signal: AbortSignal.timeout(15_000),
    },
  );
  const data = (await response.json().catch(() => null)) as {
    ok?: boolean;
    description?: string;
    error_code?: number;
    parameters?: { retry_after?: number };
  } | null;

  if (!response.ok || !data?.ok) {
    const error = new Error(
      `Telegram ${response.status}: ${data?.description ?? "request failed"}`,
    ) as Error & { retryAfter?: number; permanent?: boolean };
    if (response.status === 400 || response.status === 403) {
      error.permanent = true;
    }
    if (data?.parameters?.retry_after) {
      error.retryAfter = data.parameters.retry_after;
    }
    throw error;
  }
}

async function processTelegramOutbox() {
  if (!telegramToken || telegramRunning) return;
  telegramRunning = true;
  try {
    const pending = await prisma.telegramOutbox.findMany({
      where: { status: "PENDING", scheduledAt: { lte: new Date() } },
      orderBy: { scheduledAt: "asc" },
      take: 20,
      select: {
        id: true,
        text: true,
        replyMarkup: true,
        attempts: true,
        connection: {
          select: {
            chatId: true,
            messageThreadId: true,
            isActive: true,
            alertConfig: true,
          },
        },
      },
    });

    for (const row of pending) {
      if (shuttingDown) break;
      const alertConfig = normalizeTelegramAlertConfig(
        row.connection.alertConfig,
      );
      const quietRetryAt = telegramQuietHoursRetryAt(alertConfig);
      if (quietRetryAt) {
        await prisma.telegramOutbox.updateMany({
          where: { id: row.id, status: "PENDING" },
          data: { scheduledAt: quietRetryAt },
        });
        continue;
      }

      const claimed = await prisma.telegramOutbox.updateMany({
        where: { id: row.id, status: "PENDING" },
        data: { status: "SENDING", scheduledAt: new Date() },
      });
      if (claimed.count !== 1) continue;

      try {
        await sendTelegramOutboxRow(row);
        await prisma.telegramOutbox.update({
          where: { id: row.id },
          data: { status: "SENT", sentAt: new Date(), lastError: null },
        });
      } catch (error) {
        const attempts = row.attempts + 1;
        const permanent =
          typeof error === "object" &&
          error !== null &&
          "permanent" in error &&
          Boolean((error as { permanent?: boolean }).permanent);
        const retryAfter =
          typeof error === "object" &&
          error !== null &&
          "retryAfter" in error &&
          typeof (error as { retryAfter?: number }).retryAfter === "number"
            ? (error as { retryAfter: number }).retryAfter * 1000
            : null;
        const retryInMs =
          retryAfter ?? Math.min(300_000, 2 ** attempts * 1000);
        await prisma.telegramOutbox.update({
          where: { id: row.id },
          data: {
            status: attempts >= 5 || permanent ? "FAILED" : "PENDING",
            attempts,
            lastError:
              error instanceof Error
                ? error.message.slice(0, 500)
                : "Unknown Telegram error",
            scheduledAt: new Date(Date.now() + retryInMs),
          },
        });
        console.error("Telegram delivery failed", row.id, error);
      }
    }
  } catch (error) {
    console.error("Telegram worker cycle failed", error);
  } finally {
    telegramRunning = false;
  }
}

async function main() {
  await prisma.emailOutbox.updateMany({
    where: {
      status: "SENDING",
      scheduledAt: { lt: new Date(Date.now() - 5 * 60 * 1000) },
    },
    data: { status: "PENDING", scheduledAt: new Date() },
  });
  await prisma.telegramOutbox.updateMany({
    where: {
      status: "SENDING",
      scheduledAt: { lt: new Date(Date.now() - 5 * 60 * 1000) },
    },
    data: { status: "PENDING", scheduledAt: new Date() },
  });

  const healthServer = createServer(async (request, response) => {
    if (request.url !== "/health") {
      response.writeHead(404);
      response.end();
      return;
    }
    if (shuttingDown) {
      response.writeHead(503, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ status: "shutting-down" }));
      return;
    }
    try {
      await prisma.$queryRaw`SELECT 1`;
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ status: "ok" }));
    } catch {
      response.writeHead(503, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ status: "error" }));
    }
  });
  healthServer.listen(healthPort, "0.0.0.0", () => {
    console.log(`Email worker health endpoint on :${healthPort}/health`);
  });

  console.log(`Email worker started (driver=${driver}).`);
  if (telegramToken) {
    console.log("Telegram outbox worker started.");
  }

  function queueCycle() {
    activeCycle = activeCycle
      .then(async () => {
        if (shuttingDown) return;
        await processOutbox();
        if (shuttingDown) return;
        await processTelegramOutbox();
      })
      .catch((error) => {
        console.error("Worker cycle failed", error);
      });
    return activeCycle;
  }

  async function shutdown(signal: string) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`Worker received ${signal}, draining…`);
    if (workerTimer) {
      clearInterval(workerTimer);
      workerTimer = null;
    }
    healthServer.close();
    const forceExit = setTimeout(() => {
      console.error("Worker drain timed out.");
      process.exit(0);
    }, 20_000);
    forceExit.unref?.();
    await activeCycle.catch(() => undefined);
    clearTimeout(forceExit);
    await prisma.$disconnect().catch(() => undefined);
    process.exit(0);
  }

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  await queueCycle();
  workerTimer = setInterval(() => {
    void queueCycle();
  }, intervalMs);
}

main().catch(async (error) => {
  console.error("Email worker failed to start", error);
  await prisma.$disconnect();
  process.exit(1);
});
