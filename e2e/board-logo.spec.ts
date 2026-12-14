import { expect, test } from "@playwright/test";

import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

test("board logo uploads and removes independently of the cover", async ({
  page,
}) => {
  await signIn(page);
  const workspaceId = await createWorkspace(page, uniqueName("Logo Space"));
  const boardName = uniqueName("Logo Board");

  await page.getByRole("button", { name: /Create new board/i }).click();
  await page.locator("#board-name").fill(boardName);
  await page.getByRole("button", { name: "Create board" }).click();
  await page.waitForURL(/\/b\//, { timeout: 30_000 });
  const boardId = new URL(page.url()).pathname.split("/")[2];

  await page.getByRole("button", { name: "Board menu" }).click();
  await page.getByRole("menuitem", { name: "Change board logo" }).click();

  const dialog = page.getByRole("dialog");
  await dialog.locator('input[type="file"]').setInputFiles({
    name: "board-logo.png",
    mimeType: "image/png",
    buffer: PNG,
  });
  await expect(page.getByText("Board logo updated.")).toBeVisible({
    timeout: 15_000,
  });

  const logo = await page.request.get(`/api/board-logo/${boardId}`);
  expect(logo.status()).toBe(200);
  expect(logo.headers()["content-type"]).toContain("image/webp");
  expect((await logo.body()).byteLength).toBeGreaterThan(0);

  await page.reload();
  await expect(
    page.getByRole("button", { name: "Change board logo" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Change board logo" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Remove logo" })
    .click();
  await expect(page.getByText("Board logo removed.")).toBeVisible({
    timeout: 15_000,
  });
  expect((await page.request.get(`/api/board-logo/${boardId}`)).status()).toBe(
    404,
  );
  await expect(
    page.getByRole("button", { name: "Change board logo" }),
  ).toContainText(boardName.slice(0, 1));

  await deleteWorkspace(page, workspaceId);
});
