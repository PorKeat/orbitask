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

    await page
      .locator('input[type="file"]')
      .setInputFiles("e2e/fixtures/trello-board.json");

    await expect(
      page.getByRole("heading", { name: "Member mapping" }),
    ).toBeVisible();
    await expect(page.locator("#trello-import-name")).toHaveValue(
      "Imported Trello Board",
    );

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
    await search.fill("ali");
    await expect(
      page.getByRole("option", { name: /Alice Nguyen/ }),
    ).toBeVisible();
    await page.getByRole("option", { name: /Alice Nguyen/ }).click();
    await page.getByRole("button", { name: "Import board" }).click();
    await page.waitForURL(/\/b\//, { timeout: 30_000 });

    await expect(
      page.getByRole("heading", { name: "Imported Trello Board" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Backlog 1" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Completed 1" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "QA Report 0" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Archived card/ }),
    ).toHaveCount(0);

    await page
      .getByRole("button", { name: /^Imported card one/ })
      .click();
    await expect(page.getByText("Launch steps")).toBeVisible();
    await expect(page.getByText("Write the docs")).toBeVisible();
    await expect(page.getByText("Record the demo")).toBeVisible();
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: "Board menu" }).click();
    await page.getByRole("menuitem", { name: "Board flow" }).click();
    const flow = page.getByRole("dialog", { name: /Board flow/ });
    await expect(flow).toBeVisible();
    const completedNode = flow
      .locator(".react-flow__node")
      .filter({ hasText: "Completed" });
    await expect(completedNode).toBeVisible();
    await expect(completedNode.getByText("Done", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
  } finally {
    await deleteWorkspace(page, workspaceId);
  }
});
