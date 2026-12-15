import { normalizeWorkflow, type WorkflowList } from "@/lib/workflow";
import type { TelegramAlertTargetOption } from "@/lib/telegram-shared";

/**
 * Normalize a board's saved workflow into the picker options shown in
 * Telegram alert settings. Includes columns and custom statuses (Issue,
 * Info, Done, etc.) in flow order.
 */
export function telegramAlertTargetsForBoard(
  workflow: unknown,
  lists: WorkflowList[],
): TelegramAlertTargetOption[] {
  return normalizeWorkflow(workflow, lists)
    .nodes.slice()
    .sort(
      (a, b) =>
        a.position.y - b.position.y || a.position.x - b.position.x,
    )
    .map((node) => ({
      id: node.id,
      label: node.label,
      kind: node.kind,
      color: node.color,
      role: node.role,
    }));
}

export function telegramAlertBoards(
  boards: Array<{
    id: string;
    name: string;
    workflow: unknown;
    lists: WorkflowList[];
  }>,
) {
  return boards.map((board) => ({
    id: board.id,
    name: board.name,
    targets: telegramAlertTargetsForBoard(board.workflow, board.lists),
  }));
}
