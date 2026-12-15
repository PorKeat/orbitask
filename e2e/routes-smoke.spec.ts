import { expect, test } from "@playwright/test";

import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

test("primary routes, workspace tabs, settings, and board views open from clicks", async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await signIn(page);
  const workspaceName = uniqueName("Routes Space");
  const workspaceId = await createWorkspace(page, workspaceName);
  await expect(
    page.getByRole("heading", { name: workspaceName }),
  ).toBeVisible();

  const sidebar = page.locator("aside").first();

  await sidebar.getByRole("link", { name: "My work" }).click();
  await page.waitForURL(/\/my-work$/);
  await expect(page.getByRole("heading", { name: "My work" })).toBeVisible();

  await sidebar.getByRole("link", { name: "Favorites" }).click();
  await page.waitForURL(/\/favorites$/);
  await expect(page.getByRole("heading", { name: "Favorites" })).toBeVisible();

  await sidebar.getByRole("link", { name: "Boards" }).click();
  await page.waitForURL(/\/boards$/);
  await expect(
    page.getByRole("heading", { name: "All boards" }),
  ).toBeVisible();

  await sidebar.getByRole("link", { name: "Home", exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/");
  await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();

  await sidebar.locator(`a[href="/w/${workspaceId}"]`).click();
  await page.waitForURL(new RegExp(`/w/${workspaceId}$`));
  await expect(
    page.getByRole("heading", { name: workspaceName }),
  ).toBeVisible();

  const main = page.locator("#main-content");
  await main.getByRole("link", { name: "Members", exact: true }).click();
  await page.waitForURL(new RegExp(`/w/${workspaceId}/members$`));
  await expect(page.getByRole("heading", { name: "Members" })).toBeVisible();

  await main.getByRole("link", { name: "Activity", exact: true }).click();
  await page.waitForURL(new RegExp(`/w/${workspaceId}/activity$`));
  await expect(page.getByRole("heading", { name: "Activity" })).toBeVisible();

  await main.getByRole("link", { name: "Settings", exact: true }).click();
  await page.waitForURL(new RegExp(`/w/${workspaceId}/settings$`));
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();

  await main.getByRole("link", { name: "Boards", exact: true }).click();
  await page.waitForURL(new RegExp(`/w/${workspaceId}$`));
  await expect(
    page.getByRole("heading", { name: workspaceName }),
  ).toBeVisible();

  const boardName = uniqueName("Routes Board");
  await main.getByRole("button", { name: /Create new board/i }).click();
  await page.locator("#board-name").fill(boardName);
  await page.getByRole("combobox", { name: "Methodology" }).click();
  await page
    .getByRole("option", { name: "Scrum — sprints and backlog" })
    .click();
  await page.getByRole("button", { name: "Create board" }).click();
  await page.waitForURL(/\/b\//);
  await expect(page.getByRole("heading", { name: boardName })).toBeVisible();
  const boardId = new URL(page.url()).pathname.split("/")[2];

  const views: Array<{
    value: string;
    label: string;
    check: () => Promise<void>;
  }> = [
    {
      value: "backlog",
      label: "Backlog",
      check: async () => {
        await expect(
          page.getByRole("button", { name: "New sprint" }),
        ).toBeVisible();
      },
    },
    {
      value: "table",
      label: "Table",
      check: async () => {
        await expect(page.getByLabel("Filter table cards")).toBeVisible();
      },
    },
    {
      value: "calendar",
      label: "Calendar",
      check: async () => {
        await expect(
          page.getByRole("button", { name: "Previous month" }),
        ).toBeVisible();
      },
    },
    {
      value: "timeline",
      label: "Timeline",
      check: async () => {
        await expect(
          page.getByRole("button", { name: "Previous timeline period" }),
        ).toBeVisible();
      },
    },
    {
      value: "dashboard",
      label: "Dashboard",
      check: async () => {
        await expect(
          page.getByRole("heading", { name: "Sprint burndown" }),
        ).toBeVisible();
        await expect(
          page.getByRole("heading", { name: "Velocity" }),
        ).toBeVisible();
      },
    },
    {
      value: "map",
      label: "Map",
      check: async () => {
        await expect(
          page.getByRole("heading", { name: "Located cards" }),
        ).toBeVisible();
      },
    },
    {
      value: "board",
      label: "Board",
      check: async () => {
        await expect(
          page.getByRole("button", { name: "To Do list menu" }),
        ).toBeVisible();
      },
    },
  ];

  for (const view of views) {
    await page.getByRole("button", { name: /^View:/ }).click();
    await page.getByRole("menuitem", { name: view.label, exact: true }).click();
    await page.waitForURL(
      new RegExp(`/b/${boardId}\\?view=${view.value}$`),
    );
    await view.check();
  }

  // Settings sections from the account menu.
  await page.getByRole("button", { name: "Open account menu" }).click();
  await page.getByRole("menuitem", { name: "Settings", exact: true }).click();
  await page.waitForURL(/\/settings$/);
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();

  const settingsNav = page.getByRole("navigation", { name: "Settings" });
  for (const [label, path] of [
    ["Profile", "/settings/profile"],
    ["Notifications", "/settings/notifications"],
    ["Workspaces", "/settings/workspaces"],
    ["Shortcuts", "/settings/shortcuts"],
    ["Appearance", "/settings/appearance"],
  ] as const) {
    await settingsNav.getByRole("link", { name: label }).click();
    await page.waitForURL(new RegExp(`${path}$`));
    await expect(
      page.getByRole("heading", { name: "Settings" }),
    ).toBeVisible();
  }

  await page
    .getByRole("link", { name: "Back to app", exact: true })
    .click();
  await page.waitForURL((url) => url.pathname === "/");
  await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();

  await deleteWorkspace(page, workspaceId);
  expect(pageErrors).toEqual([]);
});
