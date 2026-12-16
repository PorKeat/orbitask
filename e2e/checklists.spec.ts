import { expect, test } from "@playwright/test";

import { prisma } from "../src/lib/db";
import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

test("checklist titles and items can be edited inline and persist", async ({
  page,
}) => {
  await signIn(page);
  const workspaceId = await createWorkspace(
    page,
    uniqueName("Checklist Space"),
  );
  const boardName = uniqueName("Checklist Board");
  const cardName = uniqueName("Checklist Card");

  await page.getByRole("button", { name: /Create new board/i }).click();
  await page.locator("#board-name").fill(boardName);
  await page.getByRole("button", { name: "Create board" }).click();
  await page.waitForURL(/\/b\//, { timeout: 30_000 });
  const boardId = new URL(page.url()).pathname.split("/")[2];

  await page.getByRole("button", { name: "Add a card" }).first().click();
  const composer = page.getByPlaceholder("Enter a title…").first();
  await composer.fill(cardName);
  await composer.press("Enter");
  await page.getByRole("button", { name: cardName, exact: true }).click();

  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();

  await dialog
    .getByRole("button", { name: "Add checklist" })
    .click();
  await dialog.getByPlaceholder("Checklist title").fill("Launch steps");
  await dialog.getByRole("button", { name: "Add checklist" }).click();
  await expect(
    dialog.getByText("Launch steps", { exact: true }),
  ).toBeVisible();

  await dialog.getByPlaceholder("Add an item…").last().fill("Write docs");
  await dialog.getByPlaceholder("Add an item…").last().press("Enter");
  await expect(dialog.getByText("Write docs", { exact: true })).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Checklist, 0 of 1 complete" }),
  ).toContainText("Checklist 0/1");

  // Escape cancels editing without closing the card dialog.
  await dialog
    .getByRole("button", { name: "Edit checklist Launch steps" })
    .click();
  const titleInput = dialog.getByRole("textbox", {
    name: "Checklist title",
    exact: true,
  });
  await titleInput.fill("Discarded title");
  await titleInput.press("Escape");
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByText("Launch steps", { exact: true }),
  ).toBeVisible();

  await dialog
    .getByRole("button", { name: "Edit checklist Launch steps" })
    .click();
  await dialog
    .getByRole("textbox", { name: "Checklist title", exact: true })
    .fill("Release steps");
  await dialog.getByRole("button", { name: "Save checklist title" }).click();
  await expect(
    dialog.getByText("Release steps", { exact: true }),
  ).toBeVisible();

  await dialog.getByRole("button", { name: "Edit item Write docs" }).click();
  const itemInput = dialog.getByRole("textbox", {
    name: "Checklist item text",
    exact: true,
  });
  await itemInput.fill("Publish docs");
  await itemInput.press("Enter");
  await expect(dialog.getByText("Publish docs", { exact: true })).toBeVisible();

  // Clicking outside the inline editor also saves.
  await dialog
    .getByRole("button", { name: "Edit item Publish docs" })
    .click();
  await dialog
    .getByRole("textbox", { name: "Checklist item text", exact: true })
    .fill("Publish docs carefully");
  await dialog.getByPlaceholder("Card title").click();
  await expect(
    dialog.getByText("Publish docs carefully", { exact: true }),
  ).toBeVisible();

  await expect
    .poll(async () => {
      const updated = await prisma.card.findFirstOrThrow({
        where: { boardId, title: cardName },
        select: {
          checklists: {
            select: {
              title: true,
              items: { select: { content: true, done: true } },
            },
          },
        },
      });
      const checklist = updated.checklists[0];
      const item = checklist?.items[0];
      return `${checklist?.title ?? ""}|${item?.content ?? ""}|${item?.done ?? ""}`;
    })
    .toBe("Release steps|Publish docs carefully|false");

  await page.reload();
  await page
    .getByRole("button", { name: new RegExp(`^${cardName}`) })
    .first()
    .click();
  const reloadedDialog = page.getByRole("dialog");
  await expect(reloadedDialog).toBeVisible();
  await expect(
    reloadedDialog.getByText("Release steps", { exact: true }),
  ).toBeVisible();
  await expect(
    reloadedDialog.getByText("Publish docs carefully", { exact: true }),
  ).toBeVisible();

  await page.keyboard.press("Escape");
  await deleteWorkspace(page, workspaceId);
});
