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

test("board settings, labels, lists, and every card action", async ({ page }) => {
  await signIn(page);

  const workspaceName = uniqueName("Audit Space");
  const workspaceId = await createWorkspace(page, workspaceName);

  const boardName = uniqueName("Audit Board");
  await page.getByRole("button", { name: /Create new board/i }).click();
  await page.locator("#board-name").fill(boardName);
  await page.getByRole("button", { name: "Create board" }).click();
  await page.waitForURL(/\/b\//, { timeout: 30_000 });
  await expect(page.getByRole("heading", { name: boardName })).toBeVisible();
  const boardId = new URL(page.url()).pathname.split("/")[2];

  // Star is per-user and persists once the server action settles.
  const starResponse = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      response.url().endsWith(`/b/${boardId}`) &&
      response.headers()["x-action-revalidated"] !== undefined,
  );
  await page.getByRole("button", { name: "Star board" }).click();
  await starResponse;
  await expect(page.getByRole("button", { name: "Unstar board" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.reload();
  await expect(page.getByRole("button", { name: "Unstar board" })).toBeVisible();
  const unstarResponse = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      response.url().endsWith(`/b/${boardId}`) &&
      response.headers()["x-action-revalidated"] !== undefined,
  );
  await page.getByRole("button", { name: "Unstar board" }).click();
  await unstarResponse;

  // ── Labels: create and edit ────────────────────────────────────────
  await page.getByRole("button", { name: "Board menu" }).click();
  await page.getByRole("menuitem", { name: /Manage labels/ }).click();
  let dialog = page.getByRole("dialog");
  await page.locator("#label-name").fill("QA");
  await dialog.getByRole("button", { name: "Create label" }).click();
  await expect(dialog.getByText("QA", { exact: true })).toBeVisible();

  await dialog.getByRole("button", { name: "Edit QA" }).click();
  await page.locator("#label-name").fill("QA Edited");
  await dialog.getByRole("button", { name: "Save label" }).click();
  await expect(dialog.getByText("QA Edited", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();

  // ── Lists: add, rename, delete ─────────────────────────────────────
  await page.getByRole("button", { name: "Add another list" }).click();
  await page.getByPlaceholder("Enter list title…").fill("QA List");
  await page.getByRole("button", { name: "Add list" }).click();
  await expect(page.getByText("QA List", { exact: true })).toBeVisible();

  await page.getByText("QA List", { exact: true }).click();
  const renameInput = page.locator(".kanban-list input").first();
  await renameInput.fill("QA Renamed");
  await renameInput.press("Enter");
  await expect(page.getByText("QA Renamed", { exact: true })).toBeVisible();

  const qaList = page
    .locator(".kanban-list")
    .filter({ hasText: "QA Renamed" })
    .first();
  await qaList.getByRole("button", { name: /list menu/ }).click();
  await page.getByRole("menuitem", { name: "Delete list" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete list" })
    .click();
  await expect(page.getByText("QA Renamed", { exact: true })).toHaveCount(0);

  // ── Card: create and exercise every control ────────────────────────
  const cardName = uniqueName("Audit Card");
  await page.getByRole("button", { name: "Add a card" }).first().click();
  const composer = page.getByPlaceholder("Enter a title…").first();
  await composer.fill(cardName);
  await composer.press("Enter");
  await page.getByText(cardName, { exact: true }).click();

  dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();

  // Label picker: search, toggle, inline create/edit/delete, and colorblind mode
  await dialog.getByRole("button", { name: "Edit labels" }).click();
  const labelsPopover = page.locator("[data-slot=popover-content]");
  await expect(
    labelsPopover.getByRole("button", { name: /Enable colorblind friendly mode/ }),
  ).toBeVisible();
  await labelsPopover.getByLabel("Search labels").fill("QA Edited");
  await labelsPopover
    .getByRole("button", { name: "QA Edited", exact: true })
    .click();
  await labelsPopover.getByLabel("Search labels").fill("");
  await labelsPopover
    .getByRole("button", { name: /Create a new label/ })
    .click();
  await page.locator("#card-label-name").fill("Inline");
  await labelsPopover.getByRole("button", { name: "Create label" }).click();
  await expect(
    labelsPopover.getByRole("button", { name: "Inline", exact: true }),
  ).toBeVisible({ timeout: 15_000 });
  await labelsPopover.getByRole("button", { name: "Edit Inline" }).click();
  await page.locator("#card-label-name").fill("Inline Edited");
  await labelsPopover.getByRole("button", { name: "Save label" }).click();
  await expect(
    labelsPopover.getByRole("button", { name: "Inline Edited", exact: true }),
  ).toBeVisible({ timeout: 15_000 });
  await labelsPopover
    .getByRole("button", { name: "Edit Inline Edited" })
    .click();
  await labelsPopover.getByRole("button", { name: "Delete" }).click();
  await expect(
    labelsPopover.getByRole("button", { name: "Inline Edited", exact: true }),
  ).toHaveCount(0, { timeout: 15_000 });
  await labelsPopover.getByRole("button", { name: "Close labels" }).click();
  await expect(dialog.getByText("QA Edited").first()).toBeVisible();

  // Assign current user
  await dialog.getByRole("button", { name: "Edit assignees" }).click();
  const assignMe = page.getByRole("button", { name: "Assign to me" });
  if (await assignMe.count()) {
    await assignMe.click();
    await expect(
      page.getByRole("button", { name: "Unassign all" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Unassign all" }).click();
    await dialog.getByRole("button", { name: "Edit assignees" }).click();
    await page.getByRole("button", { name: "Assign to me" }).click();
    await page.waitForTimeout(700);
  }
  await page.keyboard.press("Escape");

  // Due date
  const target = new Date();
  target.setDate(target.getDate() + 4);
  const dayKey = `${target.getMonth() + 1}/${target.getDate()}/${target.getFullYear()}`;
  await dialog.getByRole("button", { name: "Edit due date" }).click();
  await page
    .locator(`[data-slot=popover-content] button[data-day="${dayKey}"]`)
    .click();
  await page.waitForTimeout(800);
  await expect(dialog.getByText(/^[A-Z][a-z]{2} \d{1,2}$/).first()).toBeVisible();

  // Checklist: create, add item, toggle, delete
  await dialog.getByRole("button", { name: "Add checklist" }).click();
  await dialog.getByPlaceholder("Checklist title").fill("Checks");
  await dialog.getByRole("button", { name: "Add checklist" }).click();
  await expect(dialog.getByText("Checks", { exact: true })).toBeVisible();
  await dialog.getByPlaceholder("Add an item…").last().fill("Verify it works");
  await dialog.getByPlaceholder("Add an item…").last().press("Enter");
  await expect(dialog.getByText("Verify it works")).toBeVisible();
  await dialog.getByRole("checkbox").last().click();
  await page.waitForTimeout(600);
  await dialog.getByRole("button", { name: "Delete checklist" }).click();
  await page.waitForTimeout(800);
  await expect(dialog.getByText("Checks", { exact: true })).toHaveCount(0);

  // Attachment: upload, cover on/off, delete
  await dialog.locator('input[type="file"]').setInputFiles({
    name: "audit.png",
    mimeType: "image/png",
    buffer: PNG,
  });
  await expect(dialog.getByText("audit.png")).toBeVisible({ timeout: 20_000 });

  const options = dialog.getByRole("button", { name: "Attachment options" });
  await options.click();
  await page.getByRole("menuitem", { name: /Set as cover/i }).click();
  await expect(
    dialog.getByRole("button", { name: "Open cover image" }),
  ).toBeVisible();
  await page.waitForTimeout(1200);
  await options.click();
  await expect(
    page.getByRole("menuitem", { name: /Remove cover/i }),
  ).toBeVisible();
  await page.getByRole("menuitem", { name: /Remove cover/i }).click();
  await expect(
    dialog.getByRole("button", { name: "Open cover image" }),
  ).toHaveCount(0);
  await expect(
    dialog.getByRole("button", { name: "Set as cover" }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Set as cover" }).click();
  await expect(
    dialog.getByRole("button", { name: "Open cover image" }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Remove cover" }).click();
  await expect(
    dialog.getByRole("button", { name: "Open cover image" }),
  ).toHaveCount(0);
  await page.waitForTimeout(1000);
  await options.click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.waitForTimeout(1000);
  await expect(dialog.getByText("audit.png")).toHaveCount(0);

  // Watch, complete, duplicate
  await dialog.getByRole("button", { name: "Watch card" }).click();
  await expect(
    dialog.getByRole("button", { name: "Stop watching card" }),
  ).toHaveAttribute("aria-pressed", "true");
  await dialog.getByRole("button", { name: "Mark card complete" }).click();
  await page.waitForTimeout(800);
  await dialog.getByRole("button", { name: "Card actions" }).click();
  await page.getByRole("menuitem", { name: "Duplicate" }).click();
  await page.waitForTimeout(1200);

  await page.keyboard.press("Escape");
  await expect(page.getByText(`${cardName} (copy)`)).toBeVisible();
  await page.getByText(`${cardName} (copy)`).click();
  await page.waitForTimeout(700);
  const copyDialog = page.getByRole("dialog");
  await copyDialog.getByRole("button", { name: "Card actions" }).click();
  await page.getByRole("menuitem", { name: "Delete card" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete card" })
    .click();
  await page.waitForTimeout(1200);
  await expect(page.getByText(`${cardName} (copy)`)).toHaveCount(0);

  // Label and member filters.
  await page.getByRole("button", { name: /^Filter/ }).click();
  const popover = page.locator("[data-slot=popover-content]");
  await popover
    .getByRole("checkbox", { name: "Filter by QA Edited" })
    .click();
  await expect(page.getByText(cardName, { exact: true })).toBeVisible();
  await popover
    .getByRole("checkbox", { name: "Filter by QA Edited" })
    .click();
  await popover
    .getByRole("checkbox", { name: "Filter by You" })
    .click();
  await expect(page.getByText(cardName, { exact: true })).toBeVisible();
  await popover.getByRole("checkbox", { name: "Filter by You" }).click();
  await page.keyboard.press("Escape");

  // ── Board: background, switch board, rename, delete ───────────────
  await page.getByRole("button", { name: "Board menu" }).click();
  await page
    .getByRole("menuitem", { name: "Change board background" })
    .click();
  await page.getByRole("button", { name: "Aurora" }).click();
  await expect(page.getByText("Board background updated.")).toBeVisible();
  await expect(
    page.locator('[data-testid="board-cover-background"]'),
  ).toBeVisible();

  await page.getByRole("button", { name: "Board menu" }).click();
  await page.getByRole("menuitem", { name: "Switch board" }).click();
  await expect(page.getByRole("dialog").getByText("Current")).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();

  // Rename directly from the board title: Escape cancels, Enter saves.
  const renamed = `${boardName} Renamed`;
  const titleInput = page.locator("#board-name-inline");
  await page.getByRole("button", { name: "Rename board" }).click();
  await expect(titleInput).toBeVisible();
  await expect(titleInput).toBeFocused();
  await titleInput.fill("Discarded name");
  await titleInput.press("Escape");
  await expect(page.getByRole("heading", { name: boardName })).toBeVisible();

  await page.getByRole("button", { name: "Board menu" }).click();
  await page.getByRole("menuitem", { name: /Rename board/ }).click();
  await expect(titleInput).toBeVisible();
  await expect(titleInput).toBeFocused();
  await titleInput.fill(renamed);
  await titleInput.press("Enter");
  await expect(page.getByRole("heading", { name: renamed })).toBeVisible();

  await page.getByRole("button", { name: "Board menu" }).click();
  await page.getByRole("menuitem", { name: /Delete board/ }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete board" })
    .click();
  await page.waitForURL(new RegExp(`/w/${workspaceId}`), { timeout: 30_000 });

  await deleteWorkspace(page, workspaceId);
});
