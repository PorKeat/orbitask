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

test("creating a board uploads a custom cover to object storage", async ({
  page,
}) => {
  await signIn(page);
  const workspaceId = await createWorkspace(page, uniqueName("Cover Space"));
  const boardName = uniqueName("Cover Board");

  await page.getByRole("button", { name: /Create new board/i }).click();
  const dialog = page.getByRole("dialog");
  await page.locator("#board-name").fill(boardName);
  await dialog.locator('input[type="file"]').setInputFiles({
    name: "launch-cover.png",
    mimeType: "image/png",
    buffer: PNG,
  });

  await expect(dialog.getByText("Custom image")).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Replace image" }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Create board" }).click();
  await page.waitForURL(/\/b\//, { timeout: 30_000 });

  const boardId = new URL(page.url()).pathname.split("/")[2];
  const cover = await page.request.get(`/api/board-cover/${boardId}`);
  expect(cover.status()).toBe(200);
  expect(cover.headers()["content-type"]).toContain("image/webp");
  expect((await cover.body()).byteLength).toBeGreaterThan(0);

  await page.reload();
  await expect(page.getByRole("heading", { name: boardName })).toBeVisible();

  await deleteWorkspace(page, workspaceId);
});
