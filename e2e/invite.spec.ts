import { expect, test } from "@playwright/test";

import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

test.use({ permissions: ["clipboard-read", "clipboard-write"] });

test("invite link: generate, copy, join, manage member, revoke", async ({
  browser,
  page,
}) => {
  await signIn(page);

  const workspaceName = uniqueName("Invite Space");
  const workspaceId = await createWorkspace(page, workspaceName);

  await page.goto(`/w/${workspaceId}/members`);
  await page.getByRole("button", { name: "Invite people" }).click();
  await page.getByRole("tab", { name: "Invite link" }).click();
  await page.getByRole("button", { name: /Generate invite link/i }).click();
  const inviteLink = await page.locator("#invite-link").inputValue();
  expect(inviteLink).toContain("/invite/");

  await page.getByRole("button", { name: "Copy" }).click();
  const clipboard = await page.evaluate(() => navigator.clipboard.readText());
  expect(clipboard).toBe(inviteLink);
  await page.getByRole("button", { name: "Done" }).click();

  const bobContext = await browser.newContext();
  const bobPage = await bobContext.newPage();

  await bobPage.goto(inviteLink);
  const ogImage = await bobPage
    .locator('meta[property="og:image"]')
    .getAttribute("content");
  expect(ogImage).toContain("/opengraph-image");
  const ogResponse = await bobPage.request.get(ogImage!);
  expect(ogResponse.status()).toBe(200);
  expect(ogResponse.headers()["content-type"]).toContain("image/png");

  await bobPage.getByRole("link", { name: /Sign in to join/i }).click();
  await bobPage.waitForURL(/\/login/, { timeout: 30_000 });
  await bobPage.getByRole("button", { name: /Continue with Keycloak/i }).click();
  await bobPage.waitForURL(/localhost:8082/, { timeout: 30_000 });
  await bobPage.fill("#username", "bob");
  await bobPage.fill("#password", "bob");
  await bobPage.click("#kc-login");
  await bobPage.waitForURL(/\/invite\//, { timeout: 60_000 });
  await bobPage.getByRole("button", { name: "Join workspace" }).click();
  await bobPage.waitForURL(new RegExp(`/w/${workspaceId}`), {
    timeout: 30_000,
  });
  await expect(
    bobPage.getByRole("heading", { name: workspaceName }),
  ).toBeVisible();

  // The invite was single-use, and Bob now appears as a member.
  await page.reload();
  await expect(
    page.locator("#main-content").getByText("Bob Chen"),
  ).toBeVisible();

  // Promote to admin, demote, then remove.
  await page.getByRole("button", { name: "Manage Bob Chen" }).click();
  await page.getByRole("menuitem", { name: "Make admin" }).click();
  await expect(page.getByText("Role updated.")).toBeVisible();
  await page.waitForTimeout(800);
  await page.reload();

  await page.getByRole("button", { name: "Manage Bob Chen" }).click();
  await page.getByRole("menuitem", { name: "Make member" }).click();
  await page.waitForTimeout(800);
  await page.reload();

  await page.getByRole("button", { name: "Manage Bob Chen" }).click();
  await page.getByRole("menuitem", { name: "Remove from workspace" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Remove member" })
    .click();
  await expect(
    page.locator("#main-content").getByText("Bob Chen"),
  ).toHaveCount(0);

  // Generate a fresh invite and revoke it.
  await page.getByRole("button", { name: "Invite people" }).click();
  await page.getByRole("tab", { name: "Invite link" }).click();
  await page.getByRole("button", { name: /Generate invite link/i }).click();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByText("Open invite link")).toBeVisible();
  await page.getByRole("button", { name: "Revoke invite" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Revoke" })
    .click();
  await expect(page.getByText(/No pending invites/)).toBeVisible();

  // Update workspace settings.
  const renamed = uniqueName("Renamed Space");
  await page.goto(`/w/${workspaceId}/settings`);
  await page.locator("#workspace-settings-name").first().fill(renamed);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { name: renamed })).toBeVisible();

  await bobContext.close();
  await deleteWorkspace(page, workspaceId);
});
