import { expect, type Page } from "@playwright/test";

export async function signIn(
  page: Page,
  username = "alice",
  password = "alice",
) {
  await page.goto("/login");
  await page.getByRole("button", { name: /Continue with Keycloak/i }).click();
  await page.waitForURL(/localhost:8082/, { timeout: 30_000 });
  await page.fill("#username", username);
  await page.fill("#password", password);
  await page.click("#kc-login");
  await page.waitForURL(/localhost:3000\//, { timeout: 60_000 });
  await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();
}

export function uniqueName(prefix: string) {
  return `${prefix} ${Date.now().toString(36)}`;
}

export async function createWorkspace(page: Page, name: string) {
  await page.getByRole("button", { name: "Create workspace" }).click();
  await page.locator("#workspace-name").fill(name);
  await page.getByRole("button", { name: "Create workspace" }).click();
  await page.waitForURL(/\/w\//, { timeout: 30_000 });
  const workspaceId = new URL(page.url()).pathname.split("/")[2];
  return workspaceId;
}

export async function deleteWorkspace(page: Page, workspaceId: string) {
  await page.goto(`/w/${workspaceId}/settings`);
  await page.getByRole("button", { name: "Delete workspace" }).click();
  const dialog = page.getByRole("alertdialog");
  await dialog.getByRole("button", { name: "Delete workspace" }).click();
  await page.waitForURL((url) => url.pathname === "/", { timeout: 30_000 });
}

export async function switchBoardView(page: Page, name: string) {
  await page.getByRole("button", { name: /^View:/ }).click();
  await page.getByRole("menuitem", { name, exact: true }).click();
}
