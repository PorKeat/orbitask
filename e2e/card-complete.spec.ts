import { expect, test } from "@playwright/test";

import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

test("hovering a card reveals a completion circle", async ({ page }) => {
  await signIn(page);
  const workspaceId = await createWorkspace(page, uniqueName("Complete Space"));
  const boardName = uniqueName("Complete Board");

  try {
    await page.getByRole("button", { name: /Create new board/i }).click();
    await page.locator("#board-name").fill(boardName);
    await page.getByRole("button", { name: "Create board" }).click();
    await page.waitForURL(/\/b\//, { timeout: 30_000 });

    const cardName = uniqueName("Complete Card");
    await page.getByRole("button", { name: "Add a card" }).first().click();
    const composer = page.getByPlaceholder("Enter a title…").first();
    await composer.fill(cardName);
    await composer.press("Enter");

    const card = page
      .getByRole("button", { name: new RegExp(`^${cardName}`) })
      .first();
    const complete = page.getByRole("button", { name: "Mark card complete" });
    await page.mouse.move(0, 0);
    await expect(complete).toHaveCSS("opacity", "0");

    await card.hover();
    await expect(complete).toHaveCSS("opacity", "1");
    await complete.click();

    const incomplete = page.getByRole("button", {
      name: "Mark card incomplete",
    });
    await expect(incomplete).toHaveCSS("opacity", "1");
    await expect(incomplete).toHaveAttribute("aria-pressed", "true");

    await page.reload();
    await expect(
      page.getByRole("button", { name: "Mark card incomplete" }),
    ).toBeVisible();
  } finally {
    await deleteWorkspace(page, workspaceId);
  }
});
