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
    await flowDialog
      .getByRole("combobox", { name: "Auto label for this step" })
      .click();
    await expect(
      page
        .getByRole("option", { name: "Done", exact: true })
        .locator("[data-label-dot]"),
    ).toHaveAttribute("data-label-color", "#16A34A");
    await expect(
      page
        .getByRole("option", { name: "Issue", exact: true })
        .locator("[data-label-dot]"),
    ).toHaveAttribute("data-label-color", "#DC2626");
    await expect(
      page
        .getByRole("option", { name: "Info", exact: true })
        .locator("[data-label-dot]"),
    ).toHaveAttribute("data-label-color", "#0891B2");
    await expect(
      page
        .getByRole("option", { name: "Planning", exact: true })
        .locator("[data-label-dot]"),
    ).toHaveAttribute("data-label-color", "#2563EB");
    await expect(
      page
        .getByRole("option", { name: "No label", exact: true })
        .locator("[data-label-dot]"),
    ).toHaveAttribute("data-label-color", "none");
    await expect(
      page
        .getByRole("option", { name: /^Default · no label$/ })
        .locator("[data-label-dot]"),
    ).toHaveAttribute("data-label-color", "none");
    await flowDialog
      .getByRole("combobox", { name: "Auto label for this step" })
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

    // Link a custom status step to the Info label, then verify renaming and
    // recoloring the label updates the step dynamically and deleting it leaves
    // the flow healthy.
    await page.getByRole("button", { name: "Board menu" }).click();
    await page.getByRole("menuitem", { name: "Board flow" }).click();
    const linkFlowDialog = page.getByRole("dialog");
    await expect(linkFlowDialog).toBeVisible();
    await linkFlowDialog.getByRole("button", { name: "Add step" }).last().click();
    await expect(linkFlowDialog.locator("#workflow-node-label")).toHaveValue(
      "New status",
    );
    await linkFlowDialog
      .getByRole("combobox", { name: "Auto label for this step" })
      .click();
    await page
      .getByRole("option", { name: "Info", exact: true })
      .click();
    const linkCheckbox = linkFlowDialog.getByRole("checkbox", {
      name: "Use label as step name and color",
    });
    await linkCheckbox.click();
    await expect(linkCheckbox).toBeChecked();
    await expect(linkFlowDialog.locator("#workflow-node-label")).toHaveValue(
      "Info",
    );
    await expect(linkFlowDialog.locator("#workflow-node-label")).toBeDisabled();
    await linkFlowDialog.getByRole("button", { name: "Save flow" }).click();
    await expect(linkFlowDialog).toBeHidden({ timeout: 15_000 });

    let infoLabelId = "";
    await expect
      .poll(async () => {
        const label = await prisma.label.findFirst({
          where: { boardId, name: "Info" },
          select: { id: true },
        });
        infoLabelId = label?.id ?? "";
        const board = await prisma.board.findUniqueOrThrow({
          where: { id: boardId },
          select: { workflow: true },
        });
        const workflow = normalizeWorkflow(board.workflow, lists);
        const linked = workflow.nodes.find(
          (node) =>
            node.kind === "status" && node.autoLabelId === infoLabelId,
        );
        return linked
          ? {
              label: linked.label,
              color: linked.color,
              linked: linked.useLabelAsStep === true,
            }
          : null;
      })
      .toEqual({ label: "Info", color: "#0891B2", linked: true });

    await page.getByRole("button", { name: "Board menu" }).click();
    await page.getByRole("menuitem", { name: "Manage labels" }).click();
    const labelsDialog = page.getByRole("dialog");
    await labelsDialog.getByRole("button", { name: "Edit Info" }).click();
    await page.locator("#label-name").fill("Live Info");
    await labelsDialog.getByRole("button", { name: "Purple" }).click();
    await labelsDialog.getByRole("button", { name: "Save label" }).click();
    await expect(
      labelsDialog.getByText("Live Info", { exact: true }),
    ).toBeVisible({ timeout: 15_000 });
    await labelsDialog.getByRole("button", { name: "Close" }).click();

    await expect
      .poll(async () => {
        const board = await prisma.board.findUniqueOrThrow({
          where: { id: boardId },
          select: { workflow: true },
        });
        const workflow = normalizeWorkflow(board.workflow, lists);
        const linked = workflow.nodes.find(
          (node) =>
            node.kind === "status" && node.autoLabelId === infoLabelId,
        );
        return linked ? { label: linked.label, color: linked.color } : null;
      })
      .toEqual({ label: "Live Info", color: "#A855F7" });

    await page.getByRole("button", { name: "Board menu" }).click();
    await page.getByRole("menuitem", { name: "Board flow" }).click();
    const renamedFlowDialog = page.getByRole("dialog");
    await renamedFlowDialog
      .getByRole("button", { name: "Live Info", exact: true })
      .click();
    await expect(
      renamedFlowDialog.locator("#workflow-node-label"),
    ).toHaveValue("Live Info");
    await expect(
      renamedFlowDialog.locator("#workflow-node-label"),
    ).toBeDisabled();
    await expect(
      renamedFlowDialog.getByRole("checkbox", {
        name: "Use label as step name and color",
      }),
    ).toBeChecked();
    await renamedFlowDialog.getByRole("button", { name: "Cancel" }).click();
    await expect(renamedFlowDialog).toBeHidden();

    await page.getByRole("button", { name: "Board menu" }).click();
    await page.getByRole("menuitem", { name: "Manage labels" }).click();
    const deleteLabelsDialog = page.getByRole("dialog");
    await deleteLabelsDialog
      .getByRole("button", { name: "Delete Live Info" })
      .click();
    await expect(
      deleteLabelsDialog.getByText("Live Info", { exact: true }),
    ).toHaveCount(0, { timeout: 15_000 });
    await deleteLabelsDialog.getByRole("button", { name: "Close" }).click();

    await expect
      .poll(async () => {
        const board = await prisma.board.findUniqueOrThrow({
          where: { id: boardId },
          select: { workflow: true },
        });
        const workflow = normalizeWorkflow(board.workflow, lists);
        const linked = workflow.nodes.find(
          (node) =>
            node.kind === "status" && node.label === "Live Info",
        );
        return linked
          ? {
              autoLabelId: linked.autoLabelId,
              linked: linked.useLabelAsStep === true,
            }
          : null;
      })
      .toEqual({ autoLabelId: null, linked: false });
  } finally {
    await deleteWorkspace(page, workspaceId);
  }
});
