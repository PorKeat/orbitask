import { expect, test } from "@playwright/test";

import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

test("card location can be chosen from a Google Maps link", async ({ page }) => {
  await signIn(page);
  const workspaceId = await createWorkspace(page, uniqueName("Location Space"));
  const boardName = uniqueName("Location Board");
  const cardName = uniqueName("Location Card");

  await page.getByRole("button", { name: /Create new board/i }).click();
  await page.locator("#board-name").fill(boardName);
  await page.getByRole("button", { name: "Create board" }).click();
  await page.waitForURL(/\/b\//, { timeout: 30_000 });

  await page.getByRole("button", { name: "Add a card" }).first().click();
  const composer = page.getByPlaceholder("Enter a title…").first();
  await composer.fill(cardName);
  await composer.press("Enter");
  await page.getByRole("button", { name: cardName, exact: true }).click();

  const card = page.getByRole("dialog");
  await card.getByRole("button", { name: "More fields" }).click();
  await card.getByRole("button", { name: "Pick on map" }).click();
  const picker = page.getByRole("dialog");
  await picker
    .getByLabel("Google Maps link")
    .fill(
      "https://www.google.com/maps/place/Phnom+Penh/@11.5564,104.9282,15z",
    );
  await expect(picker.getByText("Coordinates found.")).toBeVisible();
  await picker.getByRole("button", { name: "Use location" }).click();

  await expect(card.getByLabel("Location name")).toHaveValue("Phnom Penh");
  await expect(card.getByLabel("Latitude")).toHaveValue("11.5564");
  await expect(card.getByLabel("Longitude")).toHaveValue("104.9282");

  await page.waitForTimeout(800);
  await page.keyboard.press("Escape");
  await page.reload();
  await page.getByRole("button", { name: cardName, exact: true }).click();
  await expect(page.getByLabel("Location name")).toHaveValue("Phnom Penh");
  await expect(page.getByLabel("Latitude")).toHaveValue("11.5564");

  await deleteWorkspace(page, workspaceId);
});
