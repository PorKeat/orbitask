import "dotenv/config";

import http from "node:http";

import { expect, test } from "@playwright/test";

import { prisma } from "../src/lib/db";
import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

const PORT = 4011;

test("connects to Trello, picks a board, and imports it", async ({
  page,
}) => {
  test.setTimeout(180_000);
  let sawAuthHeader = false;
  let sawTokenInQuery = false;
  const server = http.createServer((request, response) => {
    const url = new URL(request.url ?? "/", `http://127.0.0.1:${PORT}`);
    if (url.searchParams.has("token")) sawTokenInQuery = true;
    if (
      typeof request.headers.authorization === "string" &&
      request.headers.authorization.includes("oauth_token")
    ) {
      sawAuthHeader = true;
    }
    response.setHeader("content-type", "application/json");
    const json = (value: unknown) => {
      response.end(JSON.stringify(value));
    };
    const path = url.pathname.replace(/^\/1/, "");
    if (path === "/members/me") {
      json({
        id: "trello-member-me",
        fullName: "Trello Tester",
        username: "tester",
        avatarUrl: null,
      });
      return;
    }
    if (path === "/members/me/boards") {
      json([
        {
          id: "trello-board-1",
          name: "Trello API Board",
          closed: false,
          dateLastActivity: "2026-01-02T10:00:00.000Z",
          url: "https://trello.com/b/trello-board-1",
        },
      ]);
      return;
    }
    if (path === "/boards/trello-board-1") {
      json({ id: "trello-board-1", name: "Trello API Board", closed: false });
      return;
    }
    if (path === "/boards/trello-board-1/lists") {
      json([
        { id: "tl1", name: "Backlog", pos: 100, closed: false },
        { id: "tl2", name: "Done", pos: 200, closed: false },
      ]);
      return;
    }
    if (path === "/boards/trello-board-1/labels") {
      json([{ id: "label1", name: "Bug", color: "red" }]);
      return;
    }
    if (path === "/boards/trello-board-1/members") {
      json([
        {
          id: "trello-a",
          fullName: "Alice Nguyen",
          username: "alice",
          avatarUrl: null,
        },
      ]);
      return;
    }
    if (path === "/boards/trello-board-1/cards") {
      json([
        {
          id: "tc1",
          name: "Connected card",
          desc: "Imported from the Trello API",
          idList: "tl1",
          pos: 100,
          closed: false,
          due: "2026-01-05T00:00:00.000Z",
          dueComplete: false,
          idLabels: ["label1"],
          idMembers: ["trello-a"],
          attachments: [],
          checklists: [
            {
              id: "cl1",
              name: "Checks",
              pos: 1,
              checkItems: [
                { id: "ci1", name: "Verify import", state: "complete", pos: 1 },
              ],
            },
          ],
        },
        {
          id: "tc2",
          name: "Done card",
          desc: "",
          idList: "tl2",
          pos: 200,
          closed: false,
          dueComplete: true,
          idLabels: [],
          idMembers: [],
          attachments: [],
          checklists: [],
        },
      ]);
      return;
    }
    response.statusCode = 404;
    response.end(JSON.stringify({ message: "Not found" }));
  });
  await new Promise<void>((resolve) => {
    server.listen(PORT, "127.0.0.1", resolve);
  });

  try {
    await signIn(page);
    const workspaceId = await createWorkspace(
      page,
      uniqueName("Trello Connect Space"),
    );

    try {
      await page.getByRole("button", { name: /Create new board/i }).click();
      await page.getByRole("button", { name: "Import from Trello" }).click();
      await expect(
        page.getByRole("heading", { name: "Import from Trello" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Connect Trello", exact: true }),
      ).toBeVisible();

      await page
        .getByRole("button", { name: "Enter token manually" })
        .click();
      await page
        .getByLabel("Trello connection token")
        .fill("trellotesttoken");
      await page.getByRole("button", { name: "Connect", exact: true }).click();

      await expect(page.getByText("Trello Tester")).toBeVisible({
        timeout: 15_000,
      });
      await page
        .getByRole("combobox", { name: "Choose a Trello board" })
        .click();
      await page
        .getByRole("option", { name: "Trello API Board", exact: true })
        .click();

      await expect(
        page.getByRole("heading", { name: "Member mapping" }),
      ).toBeVisible({ timeout: 15_000 });
      await expect(page.locator("#trello-import-name")).toHaveValue(
        "Trello API Board",
      );
      await expect(page.getByText("2 lists · 2 cards")).toBeVisible();
      await expect(
        page.getByText("Card images will be copied"),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Import board" }),
      ).toBeEnabled({ timeout: 15_000 });
      await page.getByRole("button", { name: "Import board" }).click();
      await page.waitForURL(/\/b\//, { timeout: 30_000 });

      await expect(
        page.getByRole("heading", { name: "Trello API Board" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Backlog 1" }),
      ).toBeVisible();
      await expect(page.getByRole("button", { name: "Done 1" })).toBeVisible();
      await expect(
        page.getByText("Connected card", { exact: true }),
      ).toBeVisible();

      const boardId = new URL(page.url()).pathname.split("/")[2];
      const card = await prisma.card.findFirstOrThrow({
        where: { boardId, title: "Connected card" },
        select: {
          description: true,
          dueAt: true,
          labels: { select: { label: { select: { name: true } } } },
          checklists: { select: { items: { select: { content: true, done: true } } } },
        },
      });
      expect(card.description).toBe("Imported from the Trello API");
      expect(card.dueAt).not.toBeNull();
      expect(card.labels.map((entry) => entry.label.name)).toEqual(["Bug"]);
      expect(card.checklists[0]?.items[0]).toMatchObject({
        content: "Verify import",
        done: true,
      });
      const doneCard = await prisma.card.findFirstOrThrow({
        where: { boardId, title: "Done card" },
        select: { completed: true },
      });
      expect(doneCard.completed).toBe(true);
      expect(sawAuthHeader).toBe(true);
      expect(sawTokenInQuery).toBe(false);
    } finally {
      await deleteWorkspace(page, workspaceId);
    }
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
