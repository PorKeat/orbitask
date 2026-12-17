import "dotenv/config";
import type { Prisma } from "@prisma/client";
import { expect, test } from "@playwright/test";

import { prisma } from "../src/lib/db";
import { normalizeWorkflow, workflowNodeForList } from "../src/lib/workflow";
import {
  createWorkspace,
  deleteWorkspace,
  signIn,
  uniqueName,
} from "./helpers";

test("Telegram alerts cover assignments, moves, completion, and selected targets", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await signIn(page);
  const workspaceId = await createWorkspace(page, uniqueName("TG Flow Space"));
  const boardName = uniqueName("TG Flow Board");

  try {
    await page.getByRole("button", { name: /Create new board/i }).click();
    await page.locator("#board-name").fill(boardName);
    await page.getByRole("button", { name: "Create board" }).click();
    await page.waitForURL(/\/b\//, { timeout: 30_000 });
    const boardId = new URL(page.url()).pathname.split("/")[2];

    const alice = await prisma.user.findUniqueOrThrow({
      where: { email: "alice@example.com" },
    });
    const board = await prisma.board.findUniqueOrThrow({
      where: { id: boardId },
      select: { workflow: true },
    });
    const lists = await prisma.list.findMany({
      where: { boardId, archivedAt: null },
      orderBy: { position: "asc" },
      select: { id: true, title: true, color: true },
    });
    const backlog = lists.find((list) => list.title === "Backlog")!;
    const ready = lists.find((list) => list.title === "Ready")!;
    const done = lists.find((list) => list.title === "Done")!;
    const workflow = normalizeWorkflow(board.workflow, lists);
    const readyNodeId = workflowNodeForList(workflow, ready.id)?.id;

    const connection = await prisma.telegramConnection.create({
      data: {
        workspaceId,
        boardId,
        chatId: "-1009000000001",
        chatTitle: "TG Flow Test",
        chatType: "supergroup",
        events: ["card.assigned", "card.moved", "card.completed"],
        alertConfig: { moveAlertMode: "ALL", moveAlertTargets: [] },
        createdById: alice.id,
      },
    });

    async function outboxRows() {
      return prisma.telegramOutbox.findMany({
        where: { connectionId: connection.id },
        orderBy: { createdAt: "asc" },
        select: { eventType: true, text: true },
      });
    }

    // Assignment alert.
    await page.getByRole("button", { name: "Add a card" }).first().click();
    const composer = page.getByPlaceholder("Enter a title…").first();
    await composer.fill("Assign target card");
    await composer.press("Enter");
    await page
      .getByRole("button", { name: "Assign target card", exact: true })
      .click();
    const assignDialog = page.getByRole("dialog");
    await assignDialog.getByRole("button", { name: "Edit assignees" }).click();
    await page.getByRole("button", { name: "Assign to me" }).click();
    await page.keyboard.press("Escape");
    await assignDialog.getByRole("button", { name: "Close card" }).click();
    await expect
      .poll(async () => (await outboxRows()).map((row) => row.eventType))
      .toContain("card.assigned");
    const assignedAlert = (
      await outboxRows()
    ).find((row) => row.eventType === "card.assigned")?.text;
    expect(assignedAlert).toContain("• Assigned by <b>Alice Nguyen</b>");
    expect(assignedAlert).toContain("• Handled by Alice Nguyen");

    // Moving into the workflow Done list completes the card and emits completed.
    const completeCard = await prisma.card.create({
      data: {
        boardId,
        listId: backlog.id,
        title: "Complete move card",
        position: "a1",
        createdById: alice.id,
      },
    });
    await prisma.cardMember.create({
      data: { cardId: completeCard.id, userId: alice.id },
    });
    await page.reload();
    await page.getByRole("button", { name: /^View:/ }).click();
    await page.getByRole("menuitem", { name: "Table", exact: true }).click();
    const completeRow = page
      .locator("tbody tr")
      .filter({ hasText: "Complete move card" });
    await completeRow.getByRole("combobox").first().click();
    await page.getByRole("option", { name: "Done", exact: true }).click();
    await expect
      .poll(
        async () =>
          (
            await prisma.card.findUniqueOrThrow({
              where: { id: completeCard.id },
              select: { completed: true },
            })
          ).completed,
      )
      .toBe(true);
    await expect
      .poll(async () =>
        (await outboxRows()).some(
          (row) =>
            row.eventType === "card.completed" &&
            row.text.includes("Complete move card") &&
            row.text.includes("• Moved to Done by <b>Alice Nguyen</b>") &&
            row.text.includes("• Handled by Alice Nguyen") &&
            !row.text.includes("Status: Done"),
        ),
      )
      .toBe(true);

    // Selected destinations skip unrelated moves and alert on chosen ones.
    await prisma.telegramConnection.update({
      where: { id: connection.id },
      data: {
        events: ["card.moved"],
        alertConfig: {
          moveAlertMode: "SELECTED",
          moveAlertTargets: readyNodeId ? [readyNodeId] : [],
        },
      },
    });
    const skippedCard = await prisma.card.create({
      data: {
        boardId,
        listId: backlog.id,
        title: "Not selected move",
        position: "a2",
        createdById: alice.id,
      },
    });
    await page.reload();
    const skippedRow = page
      .locator("tbody tr")
      .filter({ hasText: "Not selected move" });
    await skippedRow.getByRole("combobox").first().click();
    await page.getByRole("option", { name: "Done", exact: true }).click();
    await expect
      .poll(
        async () =>
          (
            await prisma.card.findUniqueOrThrow({
              where: { id: skippedCard.id },
              select: { completed: true },
            })
          ).completed,
      )
      .toBe(true);
    await expect
      .poll(async () =>
        (await outboxRows()).some((row) => row.text.includes("Not selected move")),
      )
      .toBe(false);

    const selectedCard = await prisma.card.create({
      data: {
        boardId,
        listId: backlog.id,
        title: "Selected ready move",
        position: "a3",
        createdById: alice.id,
      },
    });
    await page.reload();
    const selectedRow = page
      .locator("tbody tr")
      .filter({ hasText: "Selected ready move" });
    await selectedRow.getByRole("combobox").first().click();
    await page.getByRole("option", { name: "Ready", exact: true }).click();
    await expect
      .poll(async () =>
        (await outboxRows()).some(
          (row) =>
            row.eventType === "card.moved" &&
            row.text.includes("Selected ready move") &&
            row.text.includes("Moved to Ready by"),
        ),
      )
      .toBe(true);
    expect(selectedCard.id).toBeTruthy();
    expect(done.id).toBeTruthy();

    // Dynamic custom flow statuses (for example "Info") can be alerted on.
    const infoNode = {
      id: "status:info",
      label: "Info",
      kind: "status" as const,
      listId: null,
      color: "#14B8A6",
      role: "normal" as const,
      position: { x: 1200, y: 140 },
    };
    const backlogNode = workflowNodeForList(workflow, backlog.id);
    await prisma.board.update({
      where: { id: boardId },
      data: {
        workflow: {
          version: 1,
          nodes: [...workflow.nodes, infoNode],
          edges: [
            ...workflow.edges,
            {
              id: "edge:info",
              source: backlogNode?.id ?? `list:${backlog.id}`,
              target: infoNode.id,
            },
          ],
        } as unknown as Prisma.InputJsonValue,
      },
    });
    await prisma.telegramConnection.update({
      where: { id: connection.id },
      data: {
        events: ["card.moved"],
        alertConfig: {
          moveAlertMode: "SELECTED",
          moveAlertTargets: ["status:info"],
        },
      },
    });
    await prisma.card.create({
      data: {
        boardId,
        listId: backlog.id,
        title: "Flow info card",
        position: "a4",
        createdById: alice.id,
      },
    });
    await page.goto(`/b/${boardId}`);
    await page
      .getByRole("button", { name: "Flow info card", exact: true })
      .click();
    const flowDialog = page.getByRole("dialog");
    await flowDialog.getByRole("button", { name: "Next step" }).click();
    await page.getByRole("menuitem", { name: "Info", exact: true }).click();
    await expect(flowDialog).toBeHidden({ timeout: 15_000 });
    await expect
      .poll(async () =>
        (await outboxRows()).some(
          (row) =>
            row.eventType === "card.moved" &&
            row.text.includes("Flow info card") &&
            row.text.includes("Moved to Info by"),
        ),
      )
      .toBe(true);
  } finally {
    await prisma.workspace.delete({ where: { id: workspaceId } }).catch(() => {});
  }
});
