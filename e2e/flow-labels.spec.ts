import "dotenv/config";
import { expect, test } from "@playwright/test";

import { prisma } from "../src/lib/db";
import { normalizeWorkflow, workflowNodeForList } from "../src/lib/workflow";
import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

test("board flow step types apply dynamic labels and completion", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await signIn(page);
  const workspaceId = await createWorkspace(
    page,
    uniqueName("Flow Label Space"),
  );
  const boardName = uniqueName("Flow Label Board");
  const cardTitle = uniqueName("Flow label card");
  const customLabel = uniqueName("Flow Label");

  try {
    await page.getByRole("button", { name: /Create new board/i }).click();
    await page.locator("#board-name").fill(boardName);
    await page.getByRole("button", { name: "Create board" }).click();
    await page.waitForURL(/\/b\//, { timeout: 30_000 });
    const boardId = new URL(page.url()).pathname.split("/")[2];

    const labels = await prisma.label.findMany({
      where: { boardId },
      select: { name: true },
    });
    expect(labels.map((label) => label.name).sort()).toEqual(
      ["Done", "Info", "Issue", "Planning"].sort(),
    );

    const lists = await prisma.list.findMany({
      where: { boardId, archivedAt: null },
      orderBy: { position: "asc" },
      select: { id: true, title: true, color: true },
    });
    const readyList = lists.find((list) => list.title === "Ready")!;
    const reviewList = lists.find((list) => list.title === "Review / QA")!;
    expect(readyList).toBeTruthy();
    expect(reviewList).toBeTruthy();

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

    // Configure a custom label on Ready and flip Review / QA to the Issue step
    // type directly in the flow diagram.
    await page.getByRole("button", { name: "Board menu" }).click();
    await page.getByRole("menuitem", { name: "Board flow" }).click();
    const flowDialog = page.getByRole("dialog");
    await expect(flowDialog).toBeVisible();
    await flowDialog
      .getByRole("button", { name: "Ready", exact: true })
      .click();
    await flowDialog.getByRole("button", { name: "New label" }).click();
    await flowDialog.getByLabel("New label name").fill(customLabel);
    await flowDialog.getByRole("button", { name: "Create & apply" }).click();
    await expect(flowDialog.getByText("Board label")).toBeVisible();
    await flowDialog
      .getByRole("combobox", { name: "Existing label behavior" })
      .click();
    await page
      .getByRole("option", { name: "Replace with new label", exact: true })
      .click();
    await flowDialog
      .getByRole("button", { name: "Review / QA", exact: true })
      .click();
    await flowDialog.getByRole("button", { name: /^Issue/ }).click();
    await flowDialog.getByRole("button", { name: "Save flow" }).click();
    await expect(flowDialog).toBeHidden({ timeout: 15_000 });

    let customLabelId = "";
    await expect
      .poll(async () => {
        const label = await prisma.label.findFirst({
          where: { boardId, name: customLabel },
          select: { id: true },
        });
        customLabelId = label?.id ?? "";
        return Boolean(label);
      })
      .toBe(true);

    await expect
      .poll(async () => {
        const board = await prisma.board.findUniqueOrThrow({
          where: { id: boardId },
          select: { workflow: true },
        });
        const workflow = normalizeWorkflow(board.workflow, lists);
        return {
          readyLabelId:
            workflowNodeForList(workflow, readyList.id)?.autoLabelId,
          readyMode:
            workflowNodeForList(workflow, readyList.id)?.autoLabelMode,
          reviewRole: workflowNodeForList(workflow, reviewList.id)?.role,
        };
      })
      .toEqual({
        readyLabelId: customLabelId,
        readyMode: "replace",
        reviewRole: "issue",
      });

    await page.getByRole("button", { name: /^View:/ }).click();
    await page.getByRole("menuitem", { name: "Table", exact: true }).click();
    const row = page.locator("tbody tr").filter({ hasText: cardTitle });
    await expect(row).toBeVisible();

    async function moveTo(listTitle: string) {
      const currentRow = page.locator("tbody tr").filter({ hasText: cardTitle });
      await currentRow.getByRole("combobox").first().click();
      await page
        .getByRole("option", { name: listTitle, exact: true })
        .click();
      await expect(
        page
          .locator("tbody tr")
          .filter({ hasText: cardTitle })
          .getByRole("combobox")
          .first(),
      ).toContainText(listTitle);
    }

    async function expectCardState(input: {
      listTitle: string;
      completed: boolean;
      labels: string[];
    }) {
      await expect
        .poll(async () => {
          const current = await prisma.card.findUniqueOrThrow({
            where: { id: card.id },
            select: {
              completed: true,
              list: { select: { title: true } },
              labels: {
                select: { label: { select: { name: true } } },
              },
            },
          });
          return {
            listTitle: current.list.title,
            completed: current.completed,
            labels: current.labels
              .map((entry) => entry.label.name)
              .sort(),
          };
        })
        .toEqual({
          listTitle: input.listTitle,
          completed: input.completed,
          labels: [...input.labels].sort(),
        });
    }

    await moveTo("Review / QA");
    await expectCardState({
      listTitle: "Review / QA",
      completed: false,
      labels: ["Issue"],
    });

    await moveTo("Ready");
    await expectCardState({
      listTitle: "Ready",
      completed: false,
      labels: [customLabel],
    });

    await moveTo("Done");
    await expectCardState({
      listTitle: "Done",
      completed: true,
      labels: [customLabel, "Done"],
    });

    await moveTo("Ready");
    await expectCardState({
      listTitle: "Ready",
      completed: false,
      labels: [customLabel],
    });
  } finally {
    await deleteWorkspace(page, workspaceId);
  }
});
