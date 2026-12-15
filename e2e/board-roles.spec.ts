import { expect, test } from "@playwright/test";

import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

test("board roles show only allowed controls and update in realtime", async ({
  browser,
  page,
}) => {
  test.setTimeout(300_000);
  await signIn(page);
  const workspaceName = uniqueName("Board Role Space");
  const workspaceId = await createWorkspace(page, workspaceName);
  const boardName = uniqueName("Board Role Board");
  const newListName = uniqueName("Editor List");
  const daveContext = await browser.newContext();
  const erinContext = await browser.newContext();
  const bobContext = await browser.newContext();

  async function createInvite(role: "Editor" | "Commenter" | "Viewer") {
    await page.getByRole("button", { name: "Share board" }).click();
    await page.getByRole("combobox", { name: "Board role" }).click();
    await page.getByRole("option", { name: role }).click();
    await page.getByRole("button", { name: "Generate invite link" }).click();
    const input = page.getByLabel("Board invite link");
    await expect(input).toBeVisible();
    const link = await input.inputValue();
    await page.getByRole("button", { name: "Close", exact: true }).click();
    return link;
  }

  try {
    await page.getByRole("button", { name: /Create new board/i }).click();
    await page.locator("#board-name").fill(boardName);
    await page.getByRole("button", { name: "Create board" }).click();
    await page.waitForURL(/\/b\//, { timeout: 30_000 });

    const editorLink = await createInvite("Editor");
    const commenterLink = await createInvite("Commenter");
    const viewerLink = await createInvite("Viewer");

    const danPage = await daveContext.newPage();
    await signIn(danPage, "dave", "dave");
    await danPage.goto(editorLink);
    await danPage.getByRole("button", { name: "Join board" }).click();
    await danPage.waitForURL(/\/b\//, { timeout: 30_000 });

    // Editor: can create and edit, but manage-only board actions stay hidden.
    await expect(
      danPage.getByRole("button", { name: "Add a card" }).first(),
    ).toBeVisible();
    await expect(
      danPage.getByRole("button", { name: "Add another list" }),
    ).toBeVisible();
    await expect(
      danPage.getByRole("button", { name: "Share board" }),
    ).toHaveCount(0);

    await danPage.getByRole("button", { name: "Board menu" }).click();
    await expect(
      danPage.getByRole("menuitem", { name: "Manage labels" }),
    ).toBeVisible();
    await expect(
      danPage.getByRole("menuitem", { name: "Rename board" }),
    ).toHaveCount(0);
    await expect(
      danPage.getByRole("menuitem", { name: "Manage fields" }),
    ).toHaveCount(0);
    await expect(
      danPage.getByRole("menuitem", { name: "Archive board" }),
    ).toHaveCount(0);
    await expect(
      danPage.getByRole("menuitem", { name: "Delete board" }),
    ).toHaveCount(0);
    await danPage.keyboard.press("Escape");

    await danPage.getByRole("button", { name: "Add a card" }).first().click();
    const composer = danPage.getByPlaceholder("Enter a title…").first();
    await composer.fill("Editor added card");
    await composer.press("Enter");
    await expect(
      danPage.getByRole("button", { name: "Editor added card", exact: true }),
    ).toBeVisible();
    // Owner sees the new card in realtime.
    await expect(
      page.getByRole("button", { name: "Editor added card", exact: true }),
    ).toBeVisible({ timeout: 20_000 });

    // Editor creates a list; owner sees it in realtime.
    await danPage.getByRole("button", { name: "Add another list" }).click();
    const listInput = danPage.getByPlaceholder("Enter list title…");
    await listInput.fill(newListName);
    await danPage.getByRole("button", { name: "Add list" }).click();
    await expect(
      danPage.locator(".kanban-list").filter({ hasText: newListName }),
    ).toBeVisible();
    await expect(
      page.locator(".kanban-list").filter({ hasText: newListName }),
    ).toBeVisible({ timeout: 20_000 });

    // Editor edits the card; owner sees the updated title in realtime.
    await danPage
      .getByRole("button", { name: "Editor added card", exact: true })
      .click();
    const danDialog = danPage.getByRole("dialog");
    await expect(danDialog).toBeVisible();
    const titleInput = danDialog.getByPlaceholder("Card title");
    await titleInput.fill("Editor updated card");
    await titleInput.press("Tab");
    await expect(danDialog.getByText("Saved", { exact: true })).toBeVisible({
      timeout: 10_000,
    });
    await danDialog.getByRole("button", { name: "Close card" }).click();
    await expect(
      page.getByRole("button", { name: "Editor updated card", exact: true }),
    ).toBeVisible({ timeout: 20_000 });

    await danPage
      .getByRole("button", { name: `${newListName} list menu` })
      .click();
    await expect(
      danPage.getByRole("menuitem", { name: "Set WIP limit" }),
    ).toBeVisible();
    await danPage.keyboard.press("Escape");
    await daveContext.close();

    // Commenter: can comment, cannot edit cards, lists, or board settings.
    const erinPage = await erinContext.newPage();
    await signIn(erinPage, "erin", "erin");
    await erinPage.goto(commenterLink);
    await erinPage.getByRole("button", { name: "Join board" }).click();
    await erinPage.waitForURL(/\/b\//, { timeout: 30_000 });
    await expect(
      erinPage.getByRole("button", { name: "Add a card" }),
    ).toHaveCount(0);
    await expect(
      erinPage.getByRole("button", { name: "Add another list" }),
    ).toHaveCount(0);
    await expect(
      erinPage.getByRole("button", { name: /list menu$/ }),
    ).toHaveCount(0);
    await erinPage.getByRole("button", { name: "Board menu" }).click();
    await expect(
      erinPage.getByRole("menuitem", { name: "Export board" }),
    ).toBeVisible();
    await expect(
      erinPage.getByRole("menuitem", { name: "Rename board" }),
    ).toHaveCount(0);
    await expect(
      erinPage.getByRole("menuitem", { name: "Manage labels" }),
    ).toHaveCount(0);
    await expect(
      erinPage.getByRole("menuitem", { name: "Archive cards" }),
    ).toHaveCount(0);
    await erinPage.keyboard.press("Escape");

    await erinPage
      .getByRole("button", { name: "Editor updated card", exact: true })
      .click();
    const erinDialog = erinPage.getByRole("dialog");
    await expect(
      erinDialog.getByText(/You have view-only access to this board/),
    ).toBeVisible();
    await expect(
      erinDialog.getByText(/You can add comments/),
    ).toBeVisible();
    await expect(erinDialog.getByPlaceholder("Card title")).toHaveCount(0);
    await expect(
      erinDialog.getByRole("button", { name: "Edit labels" }),
    ).toHaveCount(0);
    await expect(
      erinDialog.getByRole("button", { name: "Edit priority" }),
    ).toHaveCount(0);
    await expect(
      erinDialog.getByRole("button", { name: "Edit due date" }),
    ).toHaveCount(0);
    await expect(
      erinDialog.getByRole("button", { name: "Add checklist" }),
    ).toHaveCount(0);
    await expect(
      erinDialog.getByRole("button", { name: "Add attachment" }),
    ).toHaveCount(0);

    const commentInput = erinDialog.getByPlaceholder(/Write a comment/);
    await expect(commentInput).toBeVisible();
    await commentInput.fill("Looks good from commenter");
    await erinDialog.getByRole("button", { name: "Post comment" }).click();
    await expect(
      erinDialog.getByText("Looks good from commenter"),
    ).toBeVisible();
    await erinContext.close();

    // Viewer: read-only everywhere, including the table view.
    const bobPage = await bobContext.newPage();
    await signIn(bobPage, "bob", "bob");
    await bobPage.goto(viewerLink);
    await bobPage.getByRole("button", { name: "Join board" }).click();
    await bobPage.waitForURL(/\/b\//, { timeout: 30_000 });
    await expect(
      bobPage.getByRole("button", { name: "Add a card" }),
    ).toHaveCount(0);
    await expect(
      bobPage.getByRole("button", { name: "Add another list" }),
    ).toHaveCount(0);
    await expect(
      bobPage.getByRole("button", { name: /list menu$/ }),
    ).toHaveCount(0);

    await bobPage.getByRole("button", { name: "Board menu" }).click();
    await expect(
      bobPage.getByRole("menuitem", { name: "Export board" }),
    ).toBeVisible();
    await expect(
      bobPage.getByRole("menuitem", { name: "Rename board" }),
    ).toHaveCount(0);
    await expect(
      bobPage.getByRole("menuitem", { name: "Manage labels" }),
    ).toHaveCount(0);
    await expect(
      bobPage.getByRole("menuitem", { name: "Delete board" }),
    ).toHaveCount(0);
    await bobPage.keyboard.press("Escape");

    const viewerCard = bobPage.getByRole("button", {
      name: /^Editor updated card/,
    });
    await viewerCard.click({ button: "right" });
    await expect(
      bobPage.getByRole("menuitem", { name: "Open card" }),
    ).toBeVisible();
    await expect(
      bobPage.getByRole("menuitem", { name: "Mark complete" }),
    ).toHaveCount(0);
    await expect(
      bobPage.getByRole("menuitem", { name: "Priority" }),
    ).toHaveCount(0);
    await expect(
      bobPage.getByRole("menuitem", { name: "Archive card" }),
    ).toHaveCount(0);
    await bobPage.keyboard.press("Escape");

    await viewerCard.click();
    const bobDialog = bobPage.getByRole("dialog");
    await expect(
      bobDialog.getByText("You have view-only access to this board."),
    ).toBeVisible();
    await expect(
      bobDialog.getByText(/You can add comments/),
    ).toHaveCount(0);
    await expect(bobDialog.getByPlaceholder(/Write a comment/)).toHaveCount(0);
    await expect(bobDialog.getByPlaceholder("Card title")).toHaveCount(0);
    await expect(
      bobDialog.getByRole("button", { name: "Edit labels" }),
    ).toHaveCount(0);
    await expect(
      bobDialog.getByRole("button", { name: "Edit priority" }),
    ).toHaveCount(0);
    await expect(
      bobDialog.getByRole("button", { name: "Add attachment" }),
    ).toHaveCount(0);
    await bobDialog.getByRole("button", { name: "Close card" }).click();

    await bobPage.getByRole("button", { name: /^View:/ }).click();
    await bobPage.getByRole("menuitem", { name: "Table", exact: true }).click();
    const table = bobPage.locator("table");
    await expect(table).toBeVisible();
    await expect(table.locator("input")).toHaveCount(0);
    await expect(table.locator("[role=combobox]")).toHaveCount(0);
  } finally {
    await Promise.all([
      daveContext.close(),
      erinContext.close(),
      bobContext.close(),
    ]);
    await deleteWorkspace(page, workspaceId);
  }
});
