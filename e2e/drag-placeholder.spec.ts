import { expect, test, type Locator, type Page } from "@playwright/test";

import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

async function startDrag(page: Page, source: Locator, target: Locator) {
  const from = await source.boundingBox();
  const to = await target.boundingBox();
  if (!from || !to) throw new Error("Drag source or target is not visible.");

  await page.mouse.move(from.x + from.width / 2, from.y + 10);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 10, from.y + 20, {
    steps: 4,
  });
  await page.mouse.move(to.x + to.width / 2, to.y + 24, { steps: 14 });
  await page.waitForTimeout(350);
}

test("dragging leaves a card-sized gap and tilts the preview", async ({
  page,
}) => {
  await signIn(page);
  const workspaceId = await createWorkspace(page, uniqueName("Tilt Space"));
  const boardName = uniqueName("Tilt Board");

  try {
    await page.getByRole("button", { name: /Create new board/i }).click();
    await page.locator("#board-name").fill(boardName);
    await page.getByRole("button", { name: "Create board" }).click();
    await page.waitForURL(/\/b\//, { timeout: 30_000 });

    const cardName = uniqueName("Tilt Card");
    const anchorName = uniqueName("Anchor Card");
    for (const title of [cardName, anchorName]) {
      await page.getByRole("button", { name: "Add a card" }).first().click();
      const composer = page.getByPlaceholder("Enter a title…").first();
      await composer.fill(title);
      await composer.press("Enter");
    }
    const card = page
      .getByRole("button", { name: new RegExp(`^${cardName}`) })
      .first();
    const source = page
      .locator("[data-card-id]")
      .filter({ has: card })
      .first();
    await expect(card).toBeVisible();
    const sourceBox = await source.boundingBox();
    expect(sourceBox).not.toBeNull();

    const doneList = page
      .locator(".kanban-list")
      .filter({ hasText: "Done" })
      .first();
    await startDrag(page, card, doneList);

    const placeholder = page.locator("[data-dragging]");
    await expect(placeholder).toHaveCount(1);
    await expect(placeholder).toHaveCSS("opacity", "0");
    const placeholderBox = await placeholder.boundingBox();
    expect(placeholderBox).not.toBeNull();
    expect(Math.abs(placeholderBox!.height - sourceBox!.height)).toBeLessThan(2);

    const overlay = page.locator(".drag-overlay-card");
    await expect(overlay).toBeVisible();
    await expect(overlay).toHaveCSS("animation-name", "drag-card-sway");
    await expect(overlay).toHaveCSS("transform", /matrix/);

    await page.mouse.up();
    await expect(
      doneList.getByText(cardName, { exact: true }),
    ).toBeVisible();
  } finally {
    await deleteWorkspace(page, workspaceId);
  }
});
