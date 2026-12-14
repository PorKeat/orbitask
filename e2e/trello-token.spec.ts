import { expect, test } from "@playwright/test";

test("shows a Trello token for manual copy when opened directly", async ({
  page,
}) => {
  await page.goto("/trello/token#token=test-token-123");
  await expect(
    page.getByRole("heading", { name: "Trello approved" }),
  ).toBeVisible();
  await expect(page.getByLabel("Trello token")).toHaveValue(
    "test-token-123",
  );
  await expect(page).toHaveURL(/\/trello\/token$/);
});

test("explains when Trello returned no token", async ({ page }) => {
  await page.goto("/trello/token");
  await expect(
    page.getByRole("heading", { name: "No token returned" }),
  ).toBeVisible();
});
