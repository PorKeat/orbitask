import { expect, test } from "@playwright/test";

import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

test("place search finds a Cambodia location by name", async ({ page }) => {
  await signIn(page);
  const workspaceId = await createWorkspace(
    page,
    uniqueName("Place Search Space"),
  );
  const boardName = uniqueName("Place Search Board");
  const cardName = uniqueName("Place Search Card");

  await page.getByRole("button", { name: /Create new board/i }).click();
  await page.locator("#board-name").fill(boardName);
  await page.getByRole("button", { name: "Create board" }).click();
  await page.waitForURL(/\/b\//, { timeout: 30_000 });

  await page.getByRole("button", { name: "Add a card" }).first().click();
  const composer = page.getByPlaceholder("Enter a title…").first();
  await composer.fill(cardName);
  await composer.press("Enter");
  await page.getByRole("button", { name: cardName, exact: true }).click();

  await page.route("**/api/geocode/search**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        results: [
          {
            id: "aeon-mean-chey",
            name: "AEON Mall Mean Chey",
            displayName: "AEON Mall Mean Chey, Phnom Penh, Cambodia",
            latitude: 11.598768,
            longitude: 104.888363,
          },
        ],
      }),
    }),
  );

  const card = page.getByRole("dialog");
  await card.getByRole("button", { name: "More fields" }).click();
  await card.getByRole("button", { name: "Pick on map" }).click();
  const picker = page.getByRole("dialog");
  await picker.getByLabel("Search places").fill("AEON");
  await picker.getByRole("button", { name: "Search", exact: true }).click();
  await picker.getByRole("button", { name: /AEON Mall Mean Chey/ }).click();

  await expect(picker.getByLabel("Location name")).toHaveValue(
    "AEON Mall Mean Chey",
  );
  await picker.getByRole("button", { name: "Use location" }).click();
  await expect(card.getByLabel("Location name")).toHaveValue(
    "AEON Mall Mean Chey",
  );
  await expect(card.getByLabel("Latitude")).toHaveValue("11.598768");
  await expect(card.getByLabel("Longitude")).toHaveValue("104.888363");

  await deleteWorkspace(page, workspaceId);
});
