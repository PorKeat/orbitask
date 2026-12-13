import { expect, test } from "@playwright/test";

import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

test("invite a Keycloak user by searching the directory", async ({ page }) => {
  await signIn(page);
  const workspaceId = await createWorkspace(page, uniqueName("Keycloak Space"));

  await page.goto(`/w/${workspaceId}/members`);
  await page.getByRole("button", { name: "Invite people" }).click();
  await expect(page.getByRole("tab", { name: "Search people" })).toBeVisible();

  const search = page.getByPlaceholder("Search by name, username, or email");
  await search.fill("bob");

  const inviteButton = page.getByRole("button", { name: "Invite", exact: true });
  await expect(inviteButton).toBeVisible({ timeout: 15_000 });
  await inviteButton.click();

  await expect(page.getByText(/is now a member/)).toBeVisible({
    timeout: 15_000,
  });
  await page.keyboard.press("Escape");
  await page.reload();
  await expect(
    page.locator("#main-content").getByText("Bob Chen"),
  ).toBeVisible();

  await deleteWorkspace(page, workspaceId);
});
