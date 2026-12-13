import { expect, test } from "@playwright/test";

import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

test("settings control appearance and workspace defaults", async ({ page }) => {
  await signIn(page);
  const workspaceId = await createWorkspace(
    page,
    uniqueName("Settings Space"),
  );

  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();

  await page.getByRole("button", { name: "Light", exact: true }).click();
  await expect(page.locator("html")).toHaveClass(/light/);
  await page.getByRole("button", { name: "Dark", exact: true }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);

  await page.getByRole("button", { name: "Compact", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-density", "compact");

  await page.getByRole("switch", { name: "Reduce motion" }).click();
  await expect(page.locator("html")).toHaveClass(/reduce-motion/);

  const settingsNav = page.getByRole("navigation", { name: "Settings" });
  await settingsNav.getByRole("link", { name: "Notifications" }).click();
  await expect(page).toHaveURL(/\/settings\/notifications/);
  const bell = page.getByRole("button", { name: /Notifications/ });
  await expect(bell).toBeVisible();
  await page.getByRole("switch", { name: "Mention notifications" }).click();
  await expect(bell).toHaveCount(0);
  await page.getByRole("switch", { name: "Mention notifications" }).click();
  await expect(bell).toBeVisible();

  await settingsNav.getByRole("link", { name: "Profile" }).click();
  await expect(page).toHaveURL(/\/settings\/profile/);
  await expect(page.getByText("alice@example.com")).toBeVisible();

  await settingsNav.getByRole("link", { name: "Workspaces" }).click();
  await expect(page).toHaveURL(/\/settings\/workspaces/);
  await expect(
    page.getByRole("link", { name: new RegExp("Settings Space") }).first(),
  ).toBeVisible();

  await settingsNav.getByRole("link", { name: "Shortcuts" }).click();
  await expect(page).toHaveURL(/\/settings\/shortcuts/);
  await expect(
    page.getByText("Search boards, cards, comments, and files", { exact: true }),
  ).toBeVisible();

  await settingsNav.getByRole("link", { name: "Appearance" }).click();
  await expect(page).toHaveURL(/\/settings\/appearance/);
  await expect(
    page.getByRole("button", { name: "Light", exact: true }),
  ).toBeVisible();

  await page.goto(`/w/${workspaceId}/settings`);
  await page
    .locator("#workspace-description")
    .fill("A workspace configured by the settings test.");
  await page.getByRole("button", { name: "Default visibility" }).click();
  await page.getByRole("menuitemradio", { name: /^Private/ }).click();
  await page
    .getByRole("combobox", { name: "Default methodology" })
    .click();
  await page
    .getByRole("option", { name: "Scrum — sprints and backlog" })
    .click();
  await page
    .getByRole("switch", { name: "Members can create boards" })
    .click();
  await page
    .getByRole("button", { name: "Save workspace settings" })
    .click();
  await expect(page.getByText("Workspace updated.")).toBeVisible({
    timeout: 10_000,
  });

  await page.reload();
  await expect(page.locator("#workspace-description")).toHaveValue(
    "A workspace configured by the settings test.",
  );
  await expect(
    page.getByRole("button", { name: "Default visibility" }),
  ).toContainText("Private");
  await expect(
    page.getByRole("combobox", { name: "Default methodology" }),
  ).toContainText("Scrum");
  await expect(
    page.getByRole("switch", { name: "Members can create boards" }),
  ).toHaveAttribute("aria-checked", "false");

  await page.goto(`/w/${workspaceId}`);
  await page.getByRole("button", { name: /Create new board/i }).click();
  await expect(
    page.getByRole("combobox", { name: "Methodology" }),
  ).toContainText("Scrum");
  await expect(
    page.getByRole("button", { name: "Visibility" }),
  ).toContainText("Private");

  await deleteWorkspace(page, workspaceId);
});
