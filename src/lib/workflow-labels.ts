import "server-only";

import type { Prisma } from "@prisma/client";

import {
  DEFAULT_BOARD_LABELS,
  defaultWorkflowLabelForNode,
  type BoardWorkflow,
  type WorkflowNode,
} from "@/lib/workflow";

type WorkflowLabelTx = Pick<Prisma.TransactionClient, "label" | "cardLabel">;

async function findLabelIdByName(
  tx: WorkflowLabelTx,
  boardId: string,
  name: string,
) {
  const label = await tx.label.findFirst({
    where: {
      boardId,
      name: { equals: name, mode: "insensitive" },
    },
    orderBy: { id: "asc" },
    select: { id: true },
  });
  return label?.id ?? null;
}

async function findOrCreateDefaultLabel(
  tx: WorkflowLabelTx,
  boardId: string,
  name: string,
  color: string,
  create: boolean,
) {
  const existingId = await findLabelIdByName(tx, boardId, name);
  if (existingId) return existingId;
  if (!create) return null;
  const created = await tx.label.create({
    data: { boardId, name, color },
    select: { id: true },
  });
  return created.id;
}

export async function ensureDefaultLabelsForBoard(
  tx: WorkflowLabelTx,
  boardId: string,
) {
  const existing = await tx.label.findMany({
    where: { boardId },
    select: { name: true },
  });
  const names = new Set(
    existing.map((label) => label.name.trim().toLowerCase()),
  );
  const missing = DEFAULT_BOARD_LABELS.filter(
    (label) => !names.has(label.name.toLowerCase()),
  );
  if (missing.length === 0) return;
  await tx.label.createMany({
    data: missing.map((label) => ({
      boardId,
      name: label.name,
      color: label.color,
    })),
  });
}

/**
 * Create any default labels referenced by steps that use role defaults (for
 * example a Done or Issue step without an explicit label override).
 */
export async function ensureWorkflowRoleLabels(
  tx: WorkflowLabelTx,
  boardId: string,
  workflow: BoardWorkflow,
) {
  for (const node of workflow.nodes) {
    if (node.autoLabelId !== undefined) continue;
    const fallback = defaultWorkflowLabelForNode(node);
    if (!fallback) continue;
    await findOrCreateDefaultLabel(
      tx,
      boardId,
      fallback.name,
      fallback.color,
      true,
    );
  }
}

export async function resolveWorkflowNodeAutoLabelId(
  tx: WorkflowLabelTx,
  boardId: string,
  node:
    | Pick<WorkflowNode, "role" | "autoLabelId" | "stepTypeId" | "stepType">
    | null,
  options: { createDefault?: boolean } = {},
): Promise<string | null> {
  if (!node) return null;
  if (node.autoLabelId === null) return null;
  if (typeof node.autoLabelId === "string") {
    const label = await tx.label.findFirst({
      where: { id: node.autoLabelId, boardId },
      select: { id: true },
    });
    return label?.id ?? null;
  }
  const fallback = defaultWorkflowLabelForNode(node);
  if (!fallback) return null;
  return findOrCreateDefaultLabel(
    tx,
    boardId,
    fallback.name,
    fallback.color,
    options.createDefault ?? true,
  );
}

/**
 * When a card moves between workflow steps, apply the destination step's label.
 * By default existing labels are kept. Steps configured with "replace" remove
 * labels applied by other flow steps before adding their own label. Labels the
 * user manages outside the flow are always left untouched.
 */
export async function syncCardWorkflowAutoLabel(
  tx: WorkflowLabelTx,
  input: {
    cardId: string;
    boardId: string;
    workflow: BoardWorkflow;
    targetNode: WorkflowNode | null;
  },
) {
  if (!input.targetNode) return null;
  const targetLabelId = await resolveWorkflowNodeAutoLabelId(
    tx,
    input.boardId,
    input.targetNode,
    { createDefault: true },
  );

  if (input.targetNode.autoLabelMode === "replace") {
    const flowLabelIds = new Set<string>();
    for (const node of input.workflow.nodes) {
      if (node.id === input.targetNode.id) continue;
      const labelId = await resolveWorkflowNodeAutoLabelId(
        tx,
        input.boardId,
        node,
        { createDefault: false },
      );
      if (labelId && labelId !== targetLabelId) {
        flowLabelIds.add(labelId);
      }
    }
    if (flowLabelIds.size > 0) {
      await tx.cardLabel.deleteMany({
        where: {
          cardId: input.cardId,
          labelId: { in: [...flowLabelIds] },
        },
      });
    }
  }

  if (targetLabelId) {
    await tx.cardLabel.createMany({
      data: [{ cardId: input.cardId, labelId: targetLabelId }],
      skipDuplicates: true,
    });
  }
  return targetLabelId;
}
