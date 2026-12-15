import { expect, test } from "@playwright/test";

import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

test("long lists scroll inside the column", async ({ page }) => {
  await signIn(page);
  const workspaceId = await createWorkspace(page, uniqueName("Scroll Space"));
  const boardName = uniqueName("Scroll Board");

  try {
    await page.getByRole("button", { name: /Create new board/i }).click();
    await page.locator("#board-name").fill(boardName);
    await page.getByRole("button", { name: "Create board" }).click();
    await page.waitForURL(/\/b\//, { timeout: 30_000 });

    for (let index = 1; index <= 16; index += 1) {
      await page.getByRole("button", { name: "Add a card" }).first().click();
      const composer = page.getByPlaceholder("Enter a title…").first();
      await composer.fill(`Scroll card ${index}`);
      await composer.press("Enter");
      await expect(
        page.getByRole("button", {
          name: new RegExp(`^Scroll card ${index}`),
        }),
      ).toBeVisible();
    }

    const list = page
      .locator(".kanban-list")
      .filter({ hasText: "Backlog" })
      .first();
    const metrics = await list.evaluate((element) => {
      const viewport = element.querySelector<HTMLElement>(
        '[data-slot="card-scroll"]',
      );
      if (!viewport) throw new Error("Missing card scroll area.");
      viewport.scrollTop = 240;
      return {
        listHeight: element.getBoundingClientRect().height,
        viewportHeight: viewport.clientHeight,
        scrollHeight: viewport.scrollHeight,
        scrollTop: viewport.scrollTop,
        overflowY: getComputedStyle(viewport).overflowY,
      };
    });

    expect(metrics.listHeight).toBeLessThan(900);
    expect(metrics.scrollHeight).toBeGreaterThan(metrics.viewportHeight);
    expect(["auto", "scroll"]).toContain(metrics.overflowY);
    expect(metrics.scrollTop).toBeGreaterThan(0);
  } finally {
    await deleteWorkspace(page, workspaceId);
  }
});
