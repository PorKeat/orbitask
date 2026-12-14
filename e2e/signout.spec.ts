import { expect, test } from "@playwright/test";

import { signIn } from "./helpers";

test("sign out clears the app session and Keycloak SSO", async ({ page }) => {
  await signIn(page);
  await page.getByRole("button", { name: "Open account menu" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await page.waitForURL(/\/login/, { timeout: 30_000 });
  await expect(
    page.getByRole("button", { name: /Continue with Keycloak/i }),
  ).toBeVisible();

  const cookies = await page.context().cookies();
  expect(
    cookies.some((cookie) => cookie.name.endsWith("authjs.session-token")),
  ).toBe(false);

  const session = await page.request.get("/api/auth/session");
  expect(await session.json()).toBeNull();

  // The Keycloak session must be gone too, so the next sign-in has to ask for
  // credentials instead of silently reusing the old SSO cookie.
  await page.getByRole("button", { name: /Continue with Keycloak/i }).click();
  await page.waitForURL(/localhost:8082/, { timeout: 30_000 });
  await expect(page.locator("#username")).toBeVisible();
});
