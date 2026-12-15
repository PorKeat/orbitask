import { expect, test } from "@playwright/test";

import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

test("imports a Trello board and maps its members", async ({ page }) => {
  test.setTimeout(180_000);
  await signIn(page);
  const workspaceId = await createWorkspace(page, uniqueName("Import Space"));

  try {
    await page.getByRole("button", { name: /Create new board/i }).click();
    await page.getByRole("button", { name: "Import from Trello" }).click();
    await expect(
      page.getByRole("heading", { name: "Import from Trello" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Connect Trello", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Upload JSON export instead" })
      .click();

    await page
      .locator('input[type="file"]')
      .setInputFiles("e2e/fixtures/trello-board.json");

    await expect(
      page.getByRole("heading", { name: "Member mapping" }),
    ).toBeVisible();
    await expect(page.locator("#trello-import-name")).toHaveValue(
      "Imported Trello Board",
    );
    await expect(
      page.getByRole("button", { name: /Copy card images/ }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Connect Trello", exact: true }),
    ).toBeVisible();

    await page
      .getByRole("combobox", {
        name: "Assign Alice Nguyen to an Orbitask member",
      })
      .click();
    const search = page.getByRole("combobox", {
      name: "Search people…",
    });
    await expect(search).toBeFocused();
    await search.fill("zzz");
    await expect(page.getByText("No matches")).toBeVisible();
    await search.fill("chen");
    await expect(
      page.getByRole("option", { name: /Bob Chen/ }),
    ).toBeVisible();
    await search.fill("bob");
    await expect(
      page.getByRole("option", { name: /Bob Chen/ }),
    ).toBeVisible();
    await page.getByRole("option", { name: /Bob Chen/ }).click();
    await page.getByRole("button", { name: "Import board" }).click();
    await page.waitForURL(/\/b\//, { timeout: 30_000 });

    await expect(
      page.getByRole("heading", { name: "Imported Trello Board" }),
    ).toBeVisible();
    await expect(
      page.getByRole("img", { name: /Bob Chen/ }).first(),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Backlog 1" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Completed 1" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "QA Report 0" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Archived card/ }),
    ).toHaveCount(0);
  } finally {
    await deleteWorkspace(page, workspaceId);
  }
});
