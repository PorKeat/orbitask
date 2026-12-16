import { expect, test } from "@playwright/test";

import { signIn } from "./helpers";

test("topbar help, notifications, and account menu actions", async ({ page }) => {
  await signIn(page);

  await page.getByRole("button", { name: "Help and shortcuts" }).click();
  await expect(
    page.getByRole("heading", { name: "Help & shortcuts" }),
  ).toBeVisible();
  await expect(page.getByText("Keyboard shortcuts")).toBeVisible();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: /Notifications/ }).click();
  await expect(page.getByText("Notifications", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Open account menu" }).click();
  await expect(page.getByRole("menuitem", { name: "Light" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Dark" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "System" })).toBeVisible();
  await expect(
    page.getByRole("menuitem", { name: "Create workspace" }),
  ).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Help" })).toBeVisible();
  await expect(
    page.getByRole("menuitem", { name: "Shortcuts" }),
  ).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Settings" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Sign out" })).toBeVisible();

  await page.getByRole("menuitem", { name: "Create workspace" }).click();
  await expect(
    page.getByRole("dialog").getByText("Create a workspace"),
  ).toBeVisible();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Open account menu" }).click();
  await page.getByRole("menuitem", { name: "Profile" }).click();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(
    page.getByRole("heading", { name: "Profile", exact: true }),
  ).toBeVisible();
});
