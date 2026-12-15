import { expect, test } from "@playwright/test";

import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

test("normal members see hover tooltips for header icons", async ({
  browser,
  page,
}) => {
  test.setTimeout(120_000);
  await signIn(page);
  const workspaceId = await createWorkspace(page, uniqueName("Tip Space"));
  try {
    await page.getByRole("button", { name: /Create new board/i }).click();
    await page.locator("#board-name").fill(uniqueName("Tip Board"));
    await page.getByRole("button", { name: "Create board" }).click();
    await page.waitForURL(/\/b\//, { timeout: 30_000 });
    const boardId = new URL(page.url()).pathname.split("/")[2];

    await page.goto(`/w/${workspaceId}/members`);
    await page.getByRole("button", { name: "Invite people" }).click();
    await page
      .getByPlaceholder("Search by name, username, or email")
      .fill("bob");
    const invite = page.getByRole("button", { name: "Invite", exact: true });
    await expect(invite).toBeVisible({ timeout: 15_000 });
    await invite.click();
    await expect(page.getByText(/is now a member/)).toBeVisible({
      timeout: 15_000,
    });
    await page.keyboard.press("Escape");

    const bobContext = await browser.newContext();
    const bobPage = await bobContext.newPage();
    await signIn(bobPage, "bob", "bob");
    await bobPage.goto(`/b/${boardId}`);

    const visibility = bobPage.getByLabel("Visibility: Workspace");
    await expect(visibility).toBeVisible();
    await visibility.hover();
    await expect(bobPage.getByRole("tooltip")).toHaveText(
      "Visibility: Workspace",
    );

    await bobPage.getByRole("button", { name: "Board menu" }).click();
    await expect(
      bobPage.getByRole("menuitem", { name: "Export board" }),
    ).toBeVisible();
    await bobContext.close();
  } finally {
    await deleteWorkspace(page, workspaceId);
  }
});
