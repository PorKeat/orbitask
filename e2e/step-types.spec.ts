import "dotenv/config";
import { expect, test } from "@playwright/test";

import { prisma } from "../src/lib/db";
import { normalizeWorkflow, workflowNodeForList } from "../src/lib/workflow";
import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  switchBoardView,
  uniqueName,
} from "./helpers";

test("custom step types drive completion, locking, badges, and cleanup", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await signIn(page);
  const workspaceId = await createWorkspace(
    page,
    uniqueName("Step Type Space"),
  );
  const boardName = uniqueName("Step Type Board");
  const cardTitle = uniqueName("Step type card");

  try {
    await page.getByRole("button", { name: /Create new board/i }).click();
    await page.locator("#board-name").fill(boardName);
    await page.getByRole("button", { name: "Create board" }).click();
    await page.waitForURL(/\/b\//, { timeout: 30_000 });
    const boardId = new URL(page.url()).pathname.split("/")[2];

    const lists = await prisma.list.findMany({
      where: { boardId, archivedAt: null },
      orderBy: { position: "asc" },
      select: { id: true, title: true, color: true },
    });
    const readyList = lists.find((list) => list.title === "Ready")!;
    const doneList = lists.find((list) => list.title === "Done")!;
    expect(readyList).toBeTruthy();
    expect(doneList).toBeTruthy();

    await page.getByRole("button", { name: "Add a card" }).first().click();
    const composer = page.getByPlaceholder("Enter a title…").first();
    await composer.fill(cardTitle);
    await composer.press("Enter");
    await expect(
      page.getByRole("button", { name: new RegExp(`^${cardTitle}`) }).first(),
    ).toBeVisible();
    const card = await prisma.card.findFirstOrThrow({
      where: { boardId, title: cardTitle },
      select: { id: true },
    });

    // Create a custom step type that completes cards.
    await page.getByRole("button", { name: "Board menu" }).click();
    await page.getByRole("menuitem", { name: "Step types" }).click();
    const typesDialog = page.getByRole("dialog");
    await expect(
      typesDialog.getByRole("heading", { name: "Step types" }),
    ).toBeVisible();
    await typesDialog.getByRole("button", { name: "New step type" }).click();
    await page.locator("#step-type-name").fill("Shipped");
    await page
      .locator("#step-type-description")
      .fill("Ready to hand over to the customer");
    await typesDialog.getByRole("button", { name: "Launch" }).click();
    await typesDialog.getByRole("button", { name: "Purple" }).click();
    await typesDialog
      .getByRole("checkbox", { name: "Complete card when moved here" })
      .click();
    await typesDialog.getByRole("button", { name: "Create step type" }).click();
    await expect(
      typesDialog.getByRole("button", { name: "New step type" }),
    ).toBeVisible({ timeout: 15_000 });
    const shippedType = await prisma.boardStepType.findFirstOrThrow({
      where: { boardId, name: "Shipped" },
      select: { id: true },
    });
    await typesDialog.getByRole("button", { name: "Done", exact: true }).click();
    await expect(typesDialog).toBeHidden();

    // Assign the custom type to the Ready list step.
    await page.getByRole("button", { name: "Board menu" }).click();
    await page.getByRole("menuitem", { name: "Board flow" }).click();
    const flowDialog = page.getByRole("dialog");
    await flowDialog
      .getByRole("button", { name: "Ready", exact: true })
      .click();
    await flowDialog
      .getByRole("button", { name: /Shipped/ })
      .click();
    await flowDialog.getByRole("button", { name: "Save flow" }).click();
    await expect(flowDialog).toBeHidden({ timeout: 15_000 });

    await expect
      .poll(async () => {
        const board = await prisma.board.findUniqueOrThrow({
          where: { id: boardId },
          select: { workflow: true },
        });
        const stepTypes = await prisma.boardStepType.findMany({
          where: { boardId },
          select: {
            id: true,
            name: true,
            description: true,
            icon: true,
            color: true,
            behaviors: true,
          },
        });
        const workflow = normalizeWorkflow(
          board.workflow,
          lists,
          stepTypes,
        );
        const ready = workflowNodeForList(workflow, readyList.id);
        return {
          stepTypeId: ready?.stepTypeId,
          completesCard: ready?.stepType?.behaviors.completesCard,
        };
      })
      .toEqual({
        stepTypeId: shippedType.id,
        completesCard: true,
      });

    // Moving a card into Ready completes it and shows the step badge.
    await switchBoardView(page, "Table");
    const row = page.locator("tbody tr").filter({ hasText: cardTitle });
    await row.getByRole("combobox").first().click();
    await page.getByRole("option", { name: "Ready", exact: true }).click();
    await expect
      .poll(async () => {
        const current = await prisma.card.findUniqueOrThrow({
          where: { id: card.id },
          select: { completed: true, list: { select: { title: true } } },
        });
        return { completed: current.completed, list: current.list.title };
      })
      .toEqual({ completed: true, list: "Ready" });

    await switchBoardView(page, "Board");
    const boardCard = page
      .getByRole("button", { name: new RegExp(`^${cardTitle}`) })
      .first();
    await expect(boardCard).toContainText("Ready");

    // Manage step types from inside the flow editor, enable locking, and
    // verify cards cannot move out.
    await page.getByRole("button", { name: "Board menu" }).click();
    await page.getByRole("menuitem", { name: "Board flow" }).click();
    const parentFlowDialog = page.getByRole("dialog").first();
    await parentFlowDialog
      .getByRole("button", { name: "Ready", exact: true })
      .click();
    await parentFlowDialog
      .getByRole("button", { name: "Manage step types" })
      .click();
    const lockDialog = page.getByRole("dialog");
    await lockDialog.getByRole("button", { name: "Edit Shipped" }).click();
    await lockDialog
      .getByRole("checkbox", { name: "Lock cards in this step" })
      .click();
    await lockDialog.getByRole("button", { name: "Save step type" }).click();
    await expect
      .poll(async () => {
        const type = await prisma.boardStepType.findUniqueOrThrow({
          where: { id: shippedType.id },
          select: { behaviors: true },
        });
        return type.behaviors;
      })
      .toMatchObject({ completesCard: true, lockCards: true });

    // A used custom type cannot be deleted.
    await lockDialog.getByRole("button", { name: "Delete Shipped" }).click();
    await expect(page.getByText(/used in the board flow/i)).toBeVisible({
      timeout: 10_000,
    });
    await lockDialog.getByRole("button", { name: "Back to flow" }).click();
    await expect(
      lockDialog.getByRole("heading", { name: "Step types" }),
    ).toHaveCount(0);
    await parentFlowDialog.getByRole("button", { name: "Cancel" }).click();
    await expect(parentFlowDialog).toBeHidden();

    await switchBoardView(page, "Table");
    const lockedRow = page.locator("tbody tr").filter({ hasText: cardTitle });
    await lockedRow.getByRole("combobox").first().click();
    await page.getByRole("option", { name: "Done", exact: true }).click();
    await expect(
      page.getByText(/locked from moving out/i),
    ).toBeVisible({ timeout: 10_000 });
    await expect
      .poll(async () =>
        prisma.card.findUniqueOrThrow({
          where: { id: card.id },
          select: { listId: true },
        }),
      )
      .toEqual({ listId: readyList.id });

    // Unlock and let the card finish in Done.
    await page.getByRole("button", { name: "Board menu" }).click();
    await page.getByRole("menuitem", { name: "Step types" }).click();
    const unlockDialog = page.getByRole("dialog");
    await unlockDialog.getByRole("button", { name: "Edit Shipped" }).click();
    await unlockDialog
      .getByRole("checkbox", { name: "Lock cards in this step" })
      .click();
    await unlockDialog.getByRole("button", { name: "Save step type" }).click();
    await unlockDialog.getByRole("button", { name: "Done", exact: true }).click();
    await expect(unlockDialog).toBeHidden();

    const readyRow = page.locator("tbody tr").filter({ hasText: cardTitle });
    await readyRow.getByRole("combobox").first().click();
    await page.getByRole("option", { name: "Done", exact: true }).click();
    await expect
      .poll(async () =>
        prisma.card.findUniqueOrThrow({
          where: { id: card.id },
          select: { listId: true, completed: true },
        }),
      )
      .toEqual({ listId: doneList.id, completed: true });

    // Switch Ready back to Standard and remove the unused custom type.
    await page.getByRole("button", { name: "Board menu" }).click();
    await page.getByRole("menuitem", { name: "Board flow" }).click();
    const cleanupFlowDialog = page.getByRole("dialog");
    await cleanupFlowDialog
      .getByRole("button", { name: "Ready", exact: true })
      .click();
    await cleanupFlowDialog
      .getByRole("button", { name: /^Standard/ })
      .click();
    await cleanupFlowDialog.getByRole("button", { name: "Save flow" }).click();
    await expect(cleanupFlowDialog).toBeHidden({ timeout: 15_000 });

    await page.getByRole("button", { name: "Board menu" }).click();
    await page.getByRole("menuitem", { name: "Step types" }).click();
    const cleanupDialog = page.getByRole("dialog");
    await cleanupDialog.getByRole("button", { name: "Delete Shipped" }).click();
    await expect(
      cleanupDialog.getByRole("button", { name: "Delete Shipped" }),
    ).toHaveCount(0, { timeout: 15_000 });
    await cleanupDialog.getByRole("button", { name: "Done", exact: true }).click();
    await expect(cleanupDialog).toBeHidden();
    await expect
      .poll(() =>
        prisma.boardStepType.count({ where: { id: shippedType.id } }),
      )
      .toBe(0);
  } finally {
    await deleteWorkspace(page, workspaceId);
  }
});
