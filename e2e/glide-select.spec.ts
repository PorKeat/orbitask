import { expect, test } from "@playwright/test";

import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

test("glide select works by keyboard and inside dialogs", async ({ page }) => {
  await signIn(page);
  const workspaceId = await createWorkspace(page, uniqueName("Glide Space"));

  await page.getByRole("button", { name: /Create new board/i }).click();
  await page.locator("#board-name").fill("Glide Board");

  const methodology = page.getByRole("combobox", { name: "Methodology" });
  await methodology.focus();
  await page.keyboard.press("Enter");

  const listbox = page.getByRole("listbox");
  await expect(listbox).toBeVisible();
  const box = await listbox.boundingBox();
  const viewport = page.viewportSize();
  expect(box).not.toBeNull();
  expect(viewport).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(viewport!.width);
  expect(box!.y + box!.height).toBeLessThanOrEqual(viewport!.height);

  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(methodology).toHaveText("Scrum — sprints and backlog");

  await page.getByRole("button", { name: "Create board" }).click();
  await page.waitForURL(/\/b\//, { timeout: 30_000 });

  await page.getByRole("button", { name: "Board menu" }).click();
  await page.getByRole("menuitem", { name: /Methodology/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();

  const setting = dialog.getByRole("combobox", { name: "Methodology" });
  await setting.click();
  await page.getByRole("option", { name: "Kanban — continuous flow" }).click();
  await expect(dialog).toBeVisible();
  await expect(setting).toHaveText("Kanban — continuous flow");

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  await deleteWorkspace(page, workspaceId);
});
