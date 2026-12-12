import { expect, test } from "@playwright/test";

test("login renders the React Bits orb background", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("/login");

  const canvas = page.locator("canvas");
  await expect(canvas).toBeVisible();
  const box = await canvas.boundingBox();
  expect(box?.width ?? 0).toBeGreaterThan(0);
  expect(box?.height ?? 0).toBeGreaterThan(0);

  await expect(
    page.getByRole("button", { name: /Continue with Keycloak/i }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
