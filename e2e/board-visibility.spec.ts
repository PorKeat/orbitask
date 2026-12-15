import "dotenv/config";
import { expect, test, type Page } from "@playwright/test";

import { prisma } from "../src/lib/db";
import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

test.use({ permissions: ["clipboard-read", "clipboard-write"] });

async function createBoard(
  page: Page,
  name: string,
  visibility: "Private" | "Workspace" | "Public",
) {
  await page.getByRole("button", { name: /Create new board/i }).click();
  const dialog = page.getByRole("dialog");
  await page.locator("#board-name").fill(name);
  await dialog.getByRole("combobox", { name: "Visibility" }).click();
  await page.getByRole("option", { name: visibility, exact: true }).click();
  await dialog.getByRole("button", { name: "Create board" }).click();
  await page.waitForURL(/\/b\//, { timeout: 30_000 });
  return new URL(page.url()).pathname.split("/")[2];
}

test("private, workspace, and public board visibility rules", async ({
  browser,
  page,
}) => {
  test.setTimeout(240_000);
  await signIn(page);
  const workspaceName = uniqueName("Visibility Space");
  const workspaceId = await createWorkspace(page, workspaceName);
  const privateName = uniqueName("Private Board");
  const workspaceBoardName = uniqueName("Workspace Board");
  const publicName = uniqueName("Public Board");
  const bobContext = await browser.newContext();
  const daveContext = await browser.newContext();
  const anonContext = await browser.newContext();

  try {
    const privateId = await createBoard(page, privateName, "Private");
    await expect(
      page.getByRole("button", { name: /Board visibility: Private/ }),
    ).toBeVisible();

    await page.goto(`/w/${workspaceId}`);
    const workspaceBoardId = await createBoard(
      page,
      workspaceBoardName,
      "Workspace",
    );
    await expect(
      page.getByRole("button", { name: /Board visibility: Workspace/ }),
    ).toBeVisible();

    await page.goto(`/w/${workspaceId}`);
    const publicId = await createBoard(page, publicName, "Public");
    await expect(
      page.getByRole("button", { name: /Board visibility: Public/ }),
    ).toBeVisible();

    const owner = await prisma.user.findUniqueOrThrow({
      where: { email: "alice@example.com" },
    });
    for (const [boardId, title] of [
      [privateId, "Private task"],
      [workspaceBoardId, "Workspace task"],
      [publicId, "Public task"],
    ] as const) {
      const list = await prisma.list.findFirstOrThrow({
        where: { boardId, archivedAt: null },
        orderBy: { position: "asc" },
      });
      await prisma.card.create({
        data: {
          boardId,
          listId: list.id,
          title,
          position: "a0",
          createdById: owner.id,
        },
      });
    }

    // Change visibility through the board visibility dialog and share link.
    await page.goto(`/b/${privateId}`);
    await page
      .getByRole("button", { name: /Board visibility: Private/ })
      .click();
    const visibilityDialog = page.getByRole("dialog");
    await visibilityDialog.getByRole("combobox", { name: "Visibility" }).click();
    await expect(
      page.getByText(
        "Only you, workspace admins, and invited board collaborators can open this board.",
      ),
    ).toBeVisible();
    await page.getByRole("option", { name: "Public", exact: true }).click();
    await expect(
      visibilityDialog.getByRole("textbox", { name: "Public link" }),
    ).toHaveValue(new RegExp(`/share/${privateId}$`));
    await visibilityDialog
      .getByRole("button", { name: "Copy public link" })
      .click();
    await expect(page.getByText("Public link copied.")).toBeVisible();
    const clipboard = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboard).toContain(`/share/${privateId}`);
    await visibilityDialog
      .getByRole("combobox", { name: "Visibility" })
      .click();
    await page.getByRole("option", { name: "Private", exact: true }).click();
    await visibilityDialog.getByRole("button", { name: "Cancel" }).click();

    // Bob joins the workspace as a regular member.
    await page.goto(`/w/${workspaceId}/members`);
    await page.getByRole("button", { name: "Invite people" }).click();
    await page
      .getByPlaceholder("Search by name, username, or email")
      .fill("bob");
    const inviteButton = page.getByRole("button", {
      name: "Invite",
      exact: true,
    });
    await expect(inviteButton).toBeVisible({ timeout: 15_000 });
    await inviteButton.click();
    await expect(page.getByText(/is now a member/)).toBeVisible({
      timeout: 15_000,
    });
    await page.keyboard.press("Escape");

    const bobPage = await bobContext.newPage();
    await signIn(bobPage, "bob", "bob");

    // Workspace member: sees workspace and public boards, not private.
    const bobMain = bobPage.locator("#main-content");
    await bobPage.goto(`/w/${workspaceId}`);
    await expect(
      bobMain.getByRole("link", { name: new RegExp(workspaceBoardName) }),
    ).toBeVisible();
    await expect(
      bobMain.getByRole("link", { name: new RegExp(publicName) }),
    ).toBeVisible();
    await expect(
      bobMain.getByRole("link", { name: new RegExp(privateName) }),
    ).toHaveCount(0);

    await bobPage.goto(`/boards`);
    await expect(
      bobMain.getByRole("link", { name: new RegExp(workspaceBoardName) }),
    ).toBeVisible();
    await expect(
      bobMain.getByRole("link", { name: new RegExp(publicName) }),
    ).toBeVisible();
    await expect(
      bobMain.getByRole("link", { name: new RegExp(privateName) }),
    ).toHaveCount(0);

    await bobPage.goto(`/b/${privateId}`);
    await expect(
      bobPage.getByRole("heading", { name: "Lost in orbit." }),
    ).toBeVisible();
    await bobPage.goto(`/share/${privateId}`);
    await expect(
      bobPage.getByRole("heading", { name: "Lost in orbit." }),
    ).toBeVisible();

    await bobPage.goto(`/b/${workspaceBoardId}`);
    await expect(
      bobPage.getByRole("heading", { name: workspaceBoardName }),
    ).toBeVisible();
    await expect(
      bobPage.getByRole("button", { name: "Add a card" }).first(),
    ).toBeVisible();
    await expect(
      bobPage.getByText(/View only/),
    ).toHaveCount(0);

    // Workspace members can also open public boards with edit access.
    await bobPage.goto(`/b/${publicId}`);
    await expect(
      bobPage.getByRole("heading", { name: publicName }),
    ).toBeVisible();
    await expect(
      bobPage.getByRole("button", { name: "Add a card" }).first(),
    ).toBeVisible();

    // Dave is outside the workspace.
    const davePage = await daveContext.newPage();
    await signIn(davePage, "dave", "dave");

    await davePage.goto(`/b/${privateId}`);
    await expect(
      davePage.getByRole("heading", { name: "Lost in orbit." }),
    ).toBeVisible();
    await davePage.goto(`/share/${privateId}`);
    await expect(
      davePage.getByRole("heading", { name: "Lost in orbit." }),
    ).toBeVisible();
    await davePage.goto(`/b/${workspaceBoardId}`);
    await expect(
      davePage.getByRole("heading", { name: "Lost in orbit." }),
    ).toBeVisible();
    await davePage.goto(`/share/${workspaceBoardId}`);
    await expect(
      davePage.getByRole("heading", { name: "Lost in orbit." }),
    ).toBeVisible();

    // Public boards are readable by link for signed-in users outside the workspace.
    await davePage.goto(`/b/${publicId}`);
    await expect(
      davePage.getByRole("heading", { name: publicName }),
    ).toBeVisible();
    await expect(davePage.getByText("Public task")).toBeVisible();
    await expect(
      davePage.getByText(
        "View only — you can browse this board but not make changes.",
      ),
    ).toBeVisible();
    await expect(
      davePage.getByRole("button", { name: "Add a card" }),
    ).toHaveCount(0);
    await expect(
      davePage.getByRole("button", { name: "Share board" }),
    ).toHaveCount(0);
    await davePage.getByRole("button", { name: "Board menu" }).click();
    await expect(
      davePage.getByRole("menuitem", { name: "Export board" }),
    ).toBeVisible();
    await expect(
      davePage.getByRole("menuitem", { name: "Rename board" }),
    ).toHaveCount(0);
    await expect(
      davePage.getByRole("menuitem", { name: "Delete board" }),
    ).toHaveCount(0);
    await davePage.keyboard.press("Escape");

    // The public share page adapts to signed-in and anonymous visitors.
    await davePage.goto(`/share/${publicId}`);
    await expect(
      davePage.getByRole("heading", { name: publicName }),
    ).toBeVisible();
    await expect(davePage.getByText("Public task")).toBeVisible();
    const openBoard = davePage.getByRole("link", { name: "Open board" }).first();
    await expect(openBoard).toHaveAttribute("href", `/b/${publicId}`);
    await openBoard.click();
    await expect(davePage).toHaveURL(new RegExp(`/b/${publicId}$`));
    await expect(
      davePage.getByRole("heading", { name: publicName }),
    ).toBeVisible();

    const anonPage = await anonContext.newPage();
    await anonPage.goto(`/share/${publicId}`);
    await expect(
      anonPage.getByRole("heading", { name: publicName }),
    ).toBeVisible();
    await expect(anonPage.getByText("Public task")).toBeVisible();
    await expect(
      anonPage.getByRole("link", { name: /Open in Orbitask/ }),
    ).toHaveAttribute("href", `/login?next=/b/${publicId}`);
  } finally {
    await Promise.all([
      bobContext.close(),
      daveContext.close(),
      anonContext.close(),
    ]);
    await deleteWorkspace(page, workspaceId);
  }
});

test("workspace default visibility applies to new boards", async ({
  page,
}) => {
  await signIn(page);
  const workspaceName = uniqueName("Default Visibility");
  const workspaceId = await createWorkspace(page, workspaceName);
  const boardName = uniqueName("Inherited Board");

  try {
    await page.goto(`/w/${workspaceId}/settings`);
    await page
      .getByRole("combobox", { name: "Default visibility" })
      .click();
    await page.getByRole("option", { name: "Private", exact: true }).click();
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Workspace updated.")).toBeVisible();

    await page.goto(`/w/${workspaceId}`);
    await page.getByRole("button", { name: /Create new board/i }).click();
    const dialog = page.getByRole("dialog");
    await page.locator("#board-name").fill(boardName);
    await expect(
      dialog.getByRole("combobox", { name: "Visibility" }),
    ).toContainText("Private");
    await dialog.getByRole("button", { name: "Create board" }).click();
    await page.waitForURL(/\/b\//, { timeout: 30_000 });
    await expect(
      page.getByRole("button", { name: /Board visibility: Private/ }),
    ).toBeVisible();
  } finally {
    await deleteWorkspace(page, workspaceId);
  }
});
