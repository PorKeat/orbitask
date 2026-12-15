import "dotenv/config";
import { expect, test } from "@playwright/test";

import { prisma } from "../src/lib/db";
import {
  createWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

test("closing a card opened from My work clears the card param", async ({
  page,
}) => {
  await signIn(page);
  const workspaceId = await createWorkspace(page, uniqueName("Deep Link Space"));

  try {
    await page.getByRole("button", { name: /Create new board/i }).click();
    await page.locator("#board-name").fill(uniqueName("Deep Link Board"));
    await page.getByRole("button", { name: "Create board" }).click();
    await page.waitForURL(/\/b\//, { timeout: 30_000 });
    const boardId = new URL(page.url()).pathname.split("/")[2];

    const backlog = await prisma.list.findFirstOrThrow({
      where: { boardId, title: "Backlog" },
    });
    const alice = await prisma.user.findUniqueOrThrow({
      where: { email: "alice@example.com" },
    });
    const card = await prisma.card.create({
      data: {
        boardId,
        listId: backlog.id,
        title: "Deep link card",
        position: "a0",
        createdById: alice.id,
        members: { create: [{ userId: alice.id }] },
      },
    });

    await page.goto("/my-work");
    await page.getByRole("link", { name: /^Deep link card/ }).click();
    await page.waitForURL(/\/b\/.*[?&]card=/, { timeout: 30_000 });

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Close card" }).click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(new RegExp(`/b/${boardId}$`));

    await page.reload();
    await expect(page.getByRole("dialog")).toBeHidden();

    // The board header back button returns to the previous app page.
    await page.getByRole("button", { name: "Go back" }).click();
    await page.waitForURL(/\/my-work$/, { timeout: 30_000 });

    // Keep unrelated query params such as the selected view.
    await page.goto(`/b/${boardId}?view=table&card=${card.id}`);
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "Close card" }).click();
    await expect(page).toHaveURL(new RegExp(`/b/${boardId}\\?view=table$`));
    await page.reload();
    await expect(page.getByRole("dialog")).toBeHidden();
  } finally {
    await prisma.workspace.delete({ where: { id: workspaceId } }).catch(() => {});
  }
});
