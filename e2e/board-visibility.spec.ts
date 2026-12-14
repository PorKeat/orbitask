import { expect, test } from "@playwright/test";

import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

test.use({ permissions: ["clipboard-read", "clipboard-write"] });

test("board visibility, private access, and public links", async ({
  page,
  browser,
}) => {
  await signIn(page);
  const workspaceName = uniqueName("Visibility Space");
  const workspaceId = await createWorkspace(page, workspaceName);
  const privateName = uniqueName("Private Board");
  const sharedName = uniqueName("Workspace Board");

  // Private board: validation, cover, and visibility picker.
  await page.getByRole("button", { name: /Create new board/i }).click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("button", { name: "Create board" }),
  ).toBeDisabled();
  await page.locator("#board-name").focus();
  await page.locator("#board-name").blur();
  await expect(page.getByText("Board title is required")).toBeVisible();

  await page.locator("#board-name").fill(privateName);
  await page.getByRole("button", { name: "Sunset cover" }).click();
  await expect(
    page.getByRole("button", { name: "Sunset cover" }),
  ).toHaveAttribute("aria-pressed", "true");

  await dialog.getByRole("button", { name: "Visibility" }).click();
  await expect(
    page.getByText("Only you and workspace admins can see this board."),
  ).toBeVisible();
  await page.getByRole("menuitemradio", { name: /^Private/ }).click();
  await expect(
    dialog.getByRole("button", { name: "Visibility" }),
  ).toContainText("Private");
  await dialog.getByRole("button", { name: "Create board" }).click();
  await page.waitForURL(/\/b\//, { timeout: 30_000 });
  const privateId = new URL(page.url()).pathname.split("/")[2];
  await expect(
    page.getByRole("button", { name: /Board visibility: Private/ }),
  ).toBeVisible();

  // Add a card so the public view has real content.
  await page.getByRole("button", { name: "Add a card" }).first().click();
  await page.getByPlaceholder("Enter a title…").first().fill("Public card");
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("button", { name: "Public card", exact: true }),
  ).toBeVisible();

  // A workspace board keeps the default visibility.
  await page.goto(`/w/${workspaceId}`);
  await page.getByRole("button", { name: /Create new board/i }).click();
  await page.locator("#board-name").fill(sharedName);
  await page.getByRole("button", { name: "Create board" }).click();
  await page.waitForURL(/\/b\//, { timeout: 30_000 });
  const sharedId = new URL(page.url()).pathname.split("/")[2];
  await expect(
    page.getByRole("button", { name: /Board visibility: Workspace/ }),
  ).toBeVisible();

  // Invite Bob so a second workspace member can prove the private board is hidden.
  await page.goto(`/w/${workspaceId}/members`);
  await page.getByRole("button", { name: "Invite people" }).click();
  const search = page.getByPlaceholder("Search by name, username, or email");
  await search.fill("bob");
  const inviteButton = page.getByRole("button", { name: "Invite", exact: true });
  await expect(inviteButton).toBeVisible({ timeout: 15_000 });
  await inviteButton.click();
  await expect(page.getByText(/is now a member/)).toBeVisible({
    timeout: 15_000,
  });
  await page.keyboard.press("Escape");

  const bobContext = await browser.newContext();
  const bobPage = await bobContext.newPage();
  await signIn(bobPage, "bob", "bob");
  await bobPage.goto(`/w/${workspaceId}`);
  await expect(
    bobPage
      .locator("#main-content")
      .getByRole("link", { name: sharedName, exact: false }),
  ).toBeVisible();
  await expect(
    bobPage.getByRole("link", { name: privateName, exact: false }),
  ).toHaveCount(0);
  await bobPage.goto(`/b/${privateId}`);
  await expect(
    bobPage.getByRole("heading", { name: "Lost in orbit." }),
  ).toBeVisible();

  // Make the private board public and verify the anonymous share view.
  await page.goto(`/b/${privateId}`);
  await page
    .getByRole("button", { name: /Board visibility: Private/ })
    .click();
  const visibilityDialog = page.getByRole("dialog");
  await visibilityDialog.getByRole("button", { name: "Visibility" }).click();
  await page.getByRole("menuitemradio", { name: /^Public/ }).click();
  await expect(
    visibilityDialog.getByText(/Save to enable this link/),
  ).toBeVisible();
  await visibilityDialog.getByRole("button", { name: "Save" }).click();
  await expect(
    page.getByRole("button", { name: /Board visibility: Public/ }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Board menu" }).click();
  await page.getByRole("menuitem", { name: "Copy public link" }).click();
  const clipboard = await page.evaluate(() => navigator.clipboard.readText());
  expect(clipboard).toContain(`/share/${privateId}`);

  const anonContext = await browser.newContext();
  const anonPage = await anonContext.newPage();
  await anonPage.goto(`/share/${privateId}`);
  await expect(
    anonPage.getByRole("heading", { name: privateName }),
  ).toBeVisible();
  await expect(anonPage.getByText("Public card")).toBeVisible();
  await anonPage.goto(`/share/${sharedId}`);
  await expect(
    anonPage.getByRole("heading", { name: "Lost in orbit." }),
  ).toBeVisible();

  await bobContext.close();
  await anonContext.close();
  await deleteWorkspace(page, workspaceId);
});

test("workspace default visibility applies to new boards", async ({
  page,
}) => {
  await signIn(page);
  const workspaceName = uniqueName("Default Visibility");
  const workspaceId = await createWorkspace(page, workspaceName);
  const boardName = uniqueName("Inherited Board");

  await page.goto(`/w/${workspaceId}/settings`);
  await page.getByRole("button", { name: "Default visibility" }).click();
  await page.getByRole("menuitemradio", { name: /^Private/ }).click();
  await page.getByRole("button", { name: "Save workspace settings" }).click();
  await expect(page.getByText("Workspace updated.")).toBeVisible();

  await page.goto(`/w/${workspaceId}`);
  await page.getByRole("button", { name: /Create new board/i }).click();
  const dialog = page.getByRole("dialog");
  await page.locator("#board-name").fill(boardName);
  await expect(
    dialog.getByRole("button", { name: "Visibility" }),
  ).toContainText("Private");
  await dialog.getByRole("button", { name: "Create board" }).click();
  await page.waitForURL(/\/b\//, { timeout: 30_000 });
  await expect(
    page.getByRole("button", { name: /Board visibility: Private/ }),
  ).toBeVisible();

  await deleteWorkspace(page, workspaceId);
});
