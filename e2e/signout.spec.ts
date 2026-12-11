import { expect, test } from "@playwright/test";

import { signIn } from "./helpers";

test("sign out returns to the login screen", async ({ page }) => {
  await signIn(page);
  await page.getByRole("button", { name: "Open account menu" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await page.waitForURL(/\/login/, { timeout: 30_000 });
  await expect(
    page.getByRole("button", { name: /Continue with Keycloak/i }),
  ).toBeVisible();
});
