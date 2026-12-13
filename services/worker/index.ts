import "dotenv/config";

import { createServer } from "node:http";

import { prisma } from "../../src/lib/db";

const driver = (process.env.EMAIL_DRIVER ?? "log").toLowerCase();
const resendKey = process.env.RESEND_API_KEY?.trim();
const from = process.env.EMAIL_FROM?.trim();
const intervalMs = Number(process.env.EMAIL_WORKER_INTERVAL_MS ?? 5000);
const healthPort = Number(process.env.WORKER_HEALTH_PORT ?? 3002);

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

async function main() {
  await prisma.emailOutbox.updateMany({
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
  await processOutbox();
  setInterval(() => {
    void processOutbox();
  }, intervalMs);

  process.on("SIGINT", () => {
    healthServer.close();
    void prisma.$disconnect().finally(() => process.exit(0));
  });
  process.on("SIGTERM", () => {
    healthServer.close();
    void prisma.$disconnect().finally(() => process.exit(0));
  });
}

main().catch(async (error) => {
  console.error("Email worker failed to start", error);
  await prisma.$disconnect();
  process.exit(1);
});
