import { execSync } from "node:child_process";
import { chromium } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { generateKeyBetween } from "fractional-indexing";

const prisma = new PrismaClient();
const users = [
  { username: "alice", name: "Alice Nguyen" },
  { username: "bob", name: "Bob Chen" },
  { username: "charlie", name: "Charlie Diaz" },
  { username: "dave", name: "Dave Kim" },
  { username: "erin", name: "Erin Lopez" },
  { username: "frank", name: "Frank Moore" },
];
const BASE = "http://localhost:3000";
const CARD_COUNT = Number(process.env.LOAD_CARDS ?? 120);
const HISTORY = Number(process.env.LOAD_HISTORY ?? 30);
const errors = [];
const latencies = [];
const actionTimes = [];
const cpu = { app: [], realtime: [] };
let sampler;
let workspaceId = null;

function sampleCpu() {
  for (const [key, port] of [["app", 3000], ["realtime", 3001]]) {
    try {
      const pid = execSync(`lsof -tiTCP:${port} -sTCP:LISTEN`)
        .toString()
        .trim()
        .split("\n")[0];
      if (!pid) continue;
      const value = Number(
        execSync(`ps -o %cpu= -p ${pid}`).toString().trim(),
      );
      if (Number.isFinite(value)) cpu[key].push(value);
    } catch {
      // ignore sampling races
    }
  }
}

async function signIn(page, username) {
  await page.goto(`${BASE}/login`);
  await page.getByRole("button", { name: /Continue with Keycloak/i }).click();
  await page.waitForURL(/localhost:8082/, { timeout: 30_000 });
  await page.fill("#username", username);
  await page.fill("#password", username);
  await page.click("#kc-login");
  await page.waitForURL(`${BASE}/`, { timeout: 60_000 });
}

const browser = await chromium.launch({ headless: true });
const contexts = [];
try {
  // Clean stale load-test data.
  await prisma.workspace.deleteMany({
    where: { name: { startsWith: "Load Test" } },
  });

  // Sign in every user so Auth.js creates the app-side User rows.
  for (const user of users) {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    const page = await context.newPage();
    page.on("pageerror", (error) =>
      errors.push(`${user.username}: ${error.message}`),
    );
    page.on("console", (message) => {
      if (message.type() === "error") {
        errors.push(`${user.username} console: ${message.text()}`);
      }
    });
    await signIn(page, user.username);
    contexts.push({ ...user, context, page });
  }

  const appUsers = await prisma.user.findMany({
    where: {
      email: { in: users.map((user) => `${user.username}@example.com`) },
    },
    select: { id: true, name: true, email: true },
  });
  const byEmail = new Map(appUsers.map((user) => [user.email, user]));
  const members = users.map((user) => {
    const appUser = byEmail.get(`${user.username}@example.com`);
    if (!appUser) throw new Error(`Missing app user ${user.username}`);
    return { ...user, id: appUser.id };
  });

  const workspace = await prisma.workspace.create({
    data: {
      name: `Load Test ${Date.now()}`,
      color: "#2840FF",
      members: {
        create: members.map((member, index) => ({
          userId: member.id,
          role: index === 0 ? "OWNER" : "MEMBER",
        })),
      },
    },
  });

  workspaceId = workspace.id;

  const board = await prisma.board.create({
    data: {
      workspaceId: workspace.id,
      name: "Load Board",
      coverPreset: "ocean",
    },
  });

  const listTitles = ["To Do", "In Progress", "Done"];
  let listPosition = null;
  const lists = [];
  for (const title of listTitles) {
    listPosition = generateKeyBetween(listPosition, null);
    lists.push(
      await prisma.list.create({
        data: { boardId: board.id, title, position: listPosition },
      }),
    );
  }

  let position = null;
  const targetTitle = "Load Target Card";
  for (let index = 0; index < CARD_COUNT; index += 1) {
    position = generateKeyBetween(position, null);
    await prisma.card.create({
      data: {
        boardId: board.id,
        listId: lists[0].id,
        title: index === 0 ? targetTitle : `Load Card ${index}`,
        position,
        priority: index % 5 === 0 ? "HIGH" : "NONE",
      },
    });
  }

  const target = await prisma.card.findFirst({
    where: { boardId: board.id, title: targetTitle },
  });
  for (let index = 0; index < HISTORY; index += 1) {
    await prisma.comment.create({
      data: {
        cardId: target.id,
        authorId: members[0].id,
        body: `Existing history comment ${index}`,
      },
    });
  }

  // Open the same board and card in all six browsers.
  for (const entry of contexts) {
    await entry.page.goto(`${BASE}/b/${board.id}`);
    await entry.page.getByRole("heading", { name: "Load Board" }).waitFor({
      timeout: 30_000,
    });
    await entry.page
      .getByRole("button", { name: /^Load Target Card/ })
      .first()
      .click();
    await entry.page.getByRole("dialog").waitFor({ timeout: 15_000 });
    if (HISTORY > 0) {
      await entry.page.getByText("Existing history comment 0").waitFor({
        timeout: 15_000,
      });
    }
  }

  const liveCount = await Promise.all(
    contexts.map((entry) =>
      entry.page
        .getByText("Live", { exact: true })
        .waitFor({ timeout: 15_000 })
        .then(() => true)
        .catch(() => false),
    ),
  );

  sampler = setInterval(sampleCpu, 300);

  for (let round = 1; round <= 3; round += 1) {
    const texts = contexts.map(
      (entry) => `load-r${round}-${entry.username}`,
    );
    await Promise.all(
      contexts.map((entry, index) =>
        entry.page.getByPlaceholder(/Write a comment/).fill(texts[index]),
      ),
    );

    const started = Date.now();
    await Promise.all(
      contexts.map(async (entry, index) => {
        const clickStart = Date.now();
        await entry.page
          .getByRole("button", { name: "Post comment" })
          .click();
        actionTimes.push(Date.now() - clickStart);
      }),
    );

    const pageLatencies = await Promise.all(
      contexts.map(async (entry) => {
        await Promise.all(
          texts.map((text) =>
            entry.page.getByText(text, { exact: true }).waitFor({
              state: "visible",
              timeout: 30_000,
            }),
          ),
        );
        return Date.now() - started;
      }),
    );
    latencies.push(...pageLatencies);
    console.log(
      `round ${round}: ${pageLatencies.join(", ")} ms (6 users × 6 comments)`,
    );
  }

  // Single-writer latency is the everyday case: one person posts, five watch.
  const singleText = `load-single-${Date.now()}`;
  await contexts[0].page
    .getByPlaceholder(/Write a comment/)
    .fill(singleText);
  const singleStarted = Date.now();
  await contexts[0].page
    .getByRole("button", { name: "Post comment" })
    .click();
  const singleLatencies = await Promise.all(
    contexts.slice(1).map(async (entry) => {
      await entry.page.getByText(singleText, { exact: true }).waitFor({
        state: "visible",
        timeout: 30_000,
      });
      return Date.now() - singleStarted;
    }),
  );

  clearInterval(sampler);
  sampler = null;

  const sorted = [...latencies].sort((a, b) => a - b);
  const p95 = sorted[Math.floor(sorted.length * 0.95) - 1] ?? sorted.at(-1);
  const average = Math.round(
    latencies.reduce((total, value) => total + value, 0) / latencies.length,
  );
  const actionSorted = [...actionTimes].sort((a, b) => a - b);

  const averageCpu = (values) =>
    values.length
      ? Math.round(
          (values.reduce((total, value) => total + value, 0) / values.length) *
            10,
        ) / 10
      : 0;

  console.log("\n=== 6-user realtime load test ===");
  console.log(`Sockets showing Live: ${liveCount.filter(Boolean).length}/6`);
  console.log(`Comment rounds: 3 (6 users posting concurrently each round)`);
  console.log(`Latency samples: ${latencies.length}`);
  console.log(`Average time to see all 6 comments: ${average} ms`);
  console.log(`p95 time to see all 6 comments: ${p95} ms`);
  console.log(`Slowest round: ${sorted.at(-1)} ms`);
  console.log(
    `Single writer → 5 watchers: ${singleLatencies.join(", ")} ms`,
  );
  console.log(
    `Average post-comment click: ${Math.round(
      actionTimes.reduce((total, value) => total + value, 0) /
        actionTimes.length,
    )} ms; slowest: ${actionSorted.at(-1)} ms`,
  );
  console.log(`App CPU samples: avg ${averageCpu(cpu.app)}%`);
  console.log(`Realtime CPU samples: avg ${averageCpu(cpu.realtime)}%`);
  console.log(`Page/console errors: ${errors.length}`);
  if (errors.length) console.log(errors.slice(0, 8).join("\n"));

} catch (error) {
  console.error("LOAD TEST FAILED:", error.message);
  process.exitCode = 1;
} finally {
  if (sampler) clearInterval(sampler);
  if (workspaceId) {
    await prisma.workspace
      .deleteMany({ where: { id: workspaceId } })
      .catch(() => undefined);
  }
  await Promise.all(contexts.map((entry) => entry.context.close()));
  await browser.close();
  await prisma.$disconnect();
}
