import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";

import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

test("board JSON and CSV exports contain the board cards", async ({ page }) => {
  await signIn(page);
  const workspaceId = await createWorkspace(page, uniqueName("Export Space"));
  const boardName = uniqueName("Export Board");
  const cardName = uniqueName("Export Card");

  await page.getByRole("button", { name: /Create new board/i }).click();
  await page.locator("#board-name").fill(boardName);
  await page.getByRole("button", { name: "Create board" }).click();
  await page.waitForURL(/\/b\//, { timeout: 30_000 });

  await page.getByRole("button", { name: "Add a card" }).first().click();
  const composer = page.getByPlaceholder("Enter a title…").first();
  await composer.fill(cardName);
  await composer.press("Enter");
  await expect(
    page.getByRole("button", { name: cardName, exact: true }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Board menu" }).click();
  await page.getByRole("menuitem", { name: "Export board" }).click();
  let downloadPromise = page.waitForEvent("download");
  await page.getByRole("link", { name: /JSON backup/ }).click();
  let download = await downloadPromise;
  const jsonPath = await download.path();
  expect(jsonPath).toBeTruthy();
  const json = JSON.parse(await readFile(jsonPath!, "utf8")) as {
    format: string;
    board: { name: string; cards: Array<{ title: string }> };
  };
  expect(json.format).toBe("orbitask-board-export");
  expect(json.board.name).toBe(boardName);
  expect(json.board.cards.some((card) => card.title === cardName)).toBe(true);

  await page.getByRole("button", { name: "Board menu" }).click();
  await page.getByRole("menuitem", { name: "Export board" }).click();
  downloadPromise = page.waitForEvent("download");
  await page.getByRole("link", { name: /CSV spreadsheet/ }).click();
  download = await downloadPromise;
  const csvPath = await download.path();
  expect(csvPath).toBeTruthy();
  const csv = await readFile(csvPath!, "utf8");
  expect(csv).toContain("Title");
  expect(csv).toContain(cardName);

  await deleteWorkspace(page, workspaceId);
});
