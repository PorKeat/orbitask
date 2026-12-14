import "dotenv/config";

import { expect, test } from "@playwright/test";

import { prisma } from "../src/lib/db";
import { signIn } from "./helpers";

test("sign out clears the app session and Keycloak SSO", async ({ page }) => {
  await signIn(page);
  const signedInCookies = await page.context().cookies();
  const keycloakSessionCookie = signedInCookies.find(
    (cookie) => cookie.name === "orbitask.kc_sid",
  );
  expect(keycloakSessionCookie).toBeTruthy();
  expect(keycloakSessionCookie?.httpOnly).toBe(true);

  await page.getByRole("button", { name: "Open account menu" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await page.waitForURL(/\/login/, { timeout: 30_000 });
  await expect(
    page.getByRole("button", { name: /Continue with Keycloak/i }),
  ).toBeVisible();
  expect(new URL(page.url()).origin).toBe("http://localhost:3000");

  const cookies = await page.context().cookies();
  expect(
    cookies.some((cookie) => cookie.name.endsWith("authjs.session-token")),
  ).toBe(false);
  expect(cookies.some((cookie) => cookie.name === "orbitask.kc_sid")).toBe(
    false,
  );

  const session = await page.request.get("/api/auth/session");
  expect(await session.json()).toBeNull();

  // The Keycloak session must be gone too, so the next sign-in has to ask for
  // credentials instead of silently reusing the old SSO cookie.
  await page.getByRole("button", { name: /Continue with Keycloak/i }).click();
  await page.waitForURL(/localhost:8082/, { timeout: 30_000 });
  await expect(page.locator("#username")).toBeVisible();
});

test("sign out skips confirmation when stored tokens are unusable", async ({
  page,
}) => {
  await signIn(page);
  const session = (await (
    await page.request.get("/api/auth/session")
  ).json()) as { user?: { id?: string } };
  expect(session.user?.id).toBeTruthy();

  // Simulate a user who signs out long after the stored ID token expired and
  // without a per-browser session hint. Keycloak would otherwise show its
  // "Do you want to log out?" confirmation page.
  await prisma.account.updateMany({
    where: { userId: session.user?.id, provider: "keycloak" },
    data: { id_token: null, session_state: null },
  });
  // Sessions created before the per-browser sid cookie existed.
  await page.context().clearCookies({ name: "orbitask.kc_sid" });

  await page.getByRole("button", { name: "Open account menu" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await page.waitForURL(/\/login/, { timeout: 30_000 });
  await expect(
    page.getByRole("button", { name: /Continue with Keycloak/i }),
  ).toBeVisible();
  expect(new URL(page.url()).origin).toBe("http://localhost:3000");

  await page.getByRole("button", { name: /Continue with Keycloak/i }).click();
  await page.waitForURL(/localhost:8082/, { timeout: 30_000 });
  await expect(page.locator("#username")).toBeVisible();
});
