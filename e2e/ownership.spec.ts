import { expect, test } from "@playwright/test";

import { createWorkspace, signIn, uniqueName } from "./helpers";

test("workspace ownership can be transferred", async ({ browser, page }) => {
  await signIn(page);
  const workspaceId = await createWorkspace(page, uniqueName("Owner Space"));

  await page.goto(`/w/${workspaceId}/members`);
  await page.getByRole("button", { name: "Invite people" }).click();
  await page.getByPlaceholder("Search by name, username, or email").fill("bob");
  const invite = page.getByRole("button", { name: "Invite", exact: true });
  await expect(invite).toBeVisible({ timeout: 15_000 });
  await invite.click();
  await expect(page.getByText(/is now a member/)).toBeVisible({
    timeout: 15_000,
  });
  await page.keyboard.press("Escape");
  await page.reload();

  await page.getByRole("button", { name: "Manage Bob Chen" }).click();
  await page.getByRole("menuitem", { name: "Make owner" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Transfer ownership" })
    .click();
  await expect(page.getByText("Ownership transferred.")).toBeVisible();

  const bobContext = await browser.newContext();
  const bobPage = await bobContext.newPage();
  await signIn(bobPage, "bob", "bob");

  // Bob now has full ownership and can delete the workspace.
  await bobPage.goto(`/w/${workspaceId}/settings`);
  await bobPage.getByRole("button", { name: "Delete workspace" }).click();
  await bobPage
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete workspace" })
    .click();
  await bobPage.waitForURL((url) => url.pathname === "/", {
    timeout: 30_000,
  });

  await bobContext.close();
});
