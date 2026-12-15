import { LABEL_COLORS } from "@/lib/covers";

export type WorkflowNodeKind = "list" | "status";

export type WorkflowNodeRole = "normal" | "done" | "issue" | "error";

export type WorkflowNodeAutoLabelMode = "keep" | "replace";

export type WorkflowNode = {
  id: string;
  label: string;
  kind: WorkflowNodeKind;
  listId: string | null;
  color: string;
  role: WorkflowNodeRole;
  /**
   * Label automatically attached when a card moves into this step.
   * - string: a specific board label id
   * - null: no automatic label
   * - undefined: use the default label for the step type (Done/Issue/Error)
   */
  autoLabelId?: string | null;
  /**
   * What happens to labels already on the card when it enters this step.
   * - keep (default): keep existing labels and add the step label
   * - replace: remove labels applied by other flow steps first
   */
  autoLabelMode?: WorkflowNodeAutoLabelMode;
  position: { x: number; y: number };
};

export type WorkflowEdge = {
  id: string;
  source: string;
  target: string;
  label?: string;
};

export type BoardWorkflow = {
  version: 1;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
};

export type WorkflowList = {
  id: string;
  title: string;
  color?: string | null;
};

export type WorkflowLabelLike = {
  id: string;
  name: string;
  color: string;
};

export type ResolvedWorkflowLabel = {
  id: string | null;
  name: string;
  color: string;
  isDefault: boolean;
};

export type DefaultWorkflowLabel = {
  name: string;
  color: string;
};

/**
 * Labels created on new boards and available from the flow label picker.
 * Keep this list focused on workflow status labels rather than arbitrary tags.
 */
export const DEFAULT_BOARD_LABELS: readonly DefaultWorkflowLabel[] = [
  { name: "Issue", color: "#DC2626" },
  { name: "Done", color: "#16A34A" },
  { name: "Planning", color: "#2563EB" },
  { name: "Info", color: "#0891B2" },
];

export const WORKFLOW_ROLE_DEFAULT_LABELS: Record<
  WorkflowNodeRole,
  DefaultWorkflowLabel | null
> = {
  normal: null,
  done: { name: "Done", color: "#16A34A" },
  issue: { name: "Issue", color: "#DC2626" },
  error: { name: "Error", color: "#B91C1C" },
};

export function defaultWorkflowLabelForRole(
  role: WorkflowNodeRole,
): DefaultWorkflowLabel | null {
  return WORKFLOW_ROLE_DEFAULT_LABELS[role];
}

export function resolveWorkflowNodeAutoLabel(
  node: Pick<WorkflowNode, "role" | "autoLabelId">,
  labels: WorkflowLabelLike[],
): ResolvedWorkflowLabel | null {
  if (node.autoLabelId === null) return null;
  if (typeof node.autoLabelId === "string") {
    const label = labels.find((entry) => entry.id === node.autoLabelId);
    return label
      ? {
          id: label.id,
          name: label.name,
          color: label.color,
          isDefault: false,
        }
      : null;
  }
  const fallback = defaultWorkflowLabelForRole(node.role);
  return fallback
    ? {
        id: null,
        name: fallback.name,
        color: fallback.color,
        isDefault: true,
      }
    : null;
}

const DEFAULT_COLOR = LABEL_COLORS[2].value;
const NODE_GAP = 240;

export function listWorkflowNodeId(listId: string) {
  return `list:${listId}`;
}

export function defaultWorkflow(lists: WorkflowList[]): BoardWorkflow {
  const nodes: WorkflowNode[] = lists.map((list, index) => ({
    id: listWorkflowNodeId(list.id),
    label: list.title,
    kind: "list" as const,
    listId: list.id,
    color: normalizeColor(list.color) ?? DEFAULT_COLOR,
    role: index === lists.length - 1 ? "done" : "normal",
    position: { x: index * NODE_GAP, y: 40 },
  }));

  return {
    version: 1,
    nodes,
    edges: nodes.slice(1).map((node, index) => ({
      id: `edge:${nodes[index].id}->${node.id}`,
      source: nodes[index].id,
      target: node.id,
    })),
  };
}

export function workflowNodeForList(
  workflow: BoardWorkflow,
  listId: string,
): WorkflowNode | null {
  return (
    workflow.nodes.find(
      (node) => node.kind === "list" && node.listId === listId,
    ) ?? null
  );
}

export function cardWorkflowNode(
  workflow: BoardWorkflow,
  card: { listId: string; workflowNodeId?: string | null },
): WorkflowNode | null {
  const saved = card.workflowNodeId
    ? workflow.nodes.find((node) => node.id === card.workflowNodeId)
    : null;
  return saved ?? workflowNodeForList(workflow, card.listId) ?? workflow.nodes[0] ?? null;
}

export function outgoingTransitions(
  workflow: BoardWorkflow,
  nodeId: string,
) {
  return workflow.edges
    .filter((edge) => edge.source === nodeId)
    .map((edge) => ({
      edge,
      target: workflow.nodes.find((node) => node.id === edge.target) ?? null,
    }))
    .filter(
      (entry): entry is { edge: WorkflowEdge; target: WorkflowNode } =>
        entry.target !== null,
    );
}

export function incomingTransitions(workflow: BoardWorkflow, nodeId: string) {
  return workflow.edges
    .filter((edge) => edge.target === nodeId)
    .map((edge) => ({
      edge,
      source: workflow.nodes.find((node) => node.id === edge.source) ?? null,
    }))
    .filter(
      (entry): entry is { edge: WorkflowEdge; source: WorkflowNode } =>
        entry.source !== null,
    );
}

/**
 * Reconcile a persisted workflow with the current board lists. This keeps the
 * graph useful when a column is added, renamed, recolored, or removed while
 * preserving custom status nodes and the user's manual positions/connections.
 */
export function normalizeWorkflow(
  raw: unknown,
  lists: WorkflowList[],
): BoardWorkflow {
  const parsed = parseWorkflow(raw);
  if (!parsed) return defaultWorkflow(lists);

  const listById = new Map(lists.map((list) => [list.id, list]));
  const seenIds = new Set<string>();
  const nodes: WorkflowNode[] = [];
  let maxX = 0;

  for (const node of parsed.nodes) {
    if (seenIds.has(node.id)) continue;
    if (node.kind === "list") {
      const list = node.listId ? listById.get(node.listId) : null;
      if (!list) continue;
      nodes.push({
        ...node,
        label: list.title,
        color: normalizeColor(list.color) ?? node.color,
      });
    } else {
      nodes.push(node);
    }
    seenIds.add(node.id);
    maxX = Math.max(maxX, node.position.x);
  }

  for (const list of lists) {
    if (workflowNodeForList({ version: 1, nodes, edges: [] }, list.id)) {
      continue;
    }
    let id = listWorkflowNodeId(list.id);
    let suffix = 1;
    while (seenIds.has(id)) {
      id = `${listWorkflowNodeId(list.id)}:${suffix++}`;
    }
    seenIds.add(id);
    maxX += NODE_GAP;
    nodes.push({
      id,
      label: list.title,
      kind: "list",
      listId: list.id,
      color: normalizeColor(list.color) ?? DEFAULT_COLOR,
      role: "normal",
      position: { x: maxX, y: 40 },
    });
  }

  const nodeIds = new Set(nodes.map((node) => node.id));
  const seenEdges = new Set<string>();
  const edges: WorkflowEdge[] = [];
  for (const edge of parsed.edges) {
    if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) continue;
    if (edge.source === edge.target) continue;
    const key = `${edge.source}->${edge.target}`;
    if (seenEdges.has(key)) continue;
    seenEdges.add(key);
    edges.push({ ...edge, id: `edge:${key}` });
  }

  // Keep exactly one done node. Prefer the persisted one, then fall back to the
  // final list so a board always has a meaningful completion target. Issue and
  // error roles are independent and can appear on any number of steps.
  const doneNode = nodes.find((node) => node.role === "done");
  if (doneNode) {
    for (const node of nodes) {
      if (node !== doneNode && node.role === "done") node.role = "normal";
    }
  } else {
    const listNodes = nodes.filter((node) => node.kind === "list");
    const last = listNodes[listNodes.length - 1] ?? nodes[nodes.length - 1];
    if (last) last.role = "done";
  }

  return { version: 1, nodes, edges };
}

function parseWorkflow(raw: unknown): BoardWorkflow | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  if (!Array.isArray(record.nodes) || !Array.isArray(record.edges)) {
    return null;
  }

  const nodes: WorkflowNode[] = [];
  for (const entry of record.nodes) {
    if (!entry || typeof entry !== "object") continue;
    const node = entry as Record<string, unknown>;
    const position = node.position;
    const kind = node.kind;
    if (
      typeof node.id !== "string" ||
      typeof node.label !== "string" ||
      (kind !== "list" && kind !== "status") ||
      !position ||
      typeof position !== "object"
    ) {
      continue;
    }
    const pos = position as Record<string, unknown>;
    if (typeof pos.x !== "number" || typeof pos.y !== "number") continue;
    const autoLabelId =
      typeof node.autoLabelId === "string" && node.autoLabelId.length > 0
        ? node.autoLabelId
        : node.autoLabelId === null
          ? null
          : undefined;
    const autoLabelMode =
      node.autoLabelMode === "replace"
        ? "replace"
        : node.autoLabelMode === "keep"
          ? "keep"
          : undefined;
    nodes.push({
      id: node.id,
      label: node.label,
      kind,
      listId: typeof node.listId === "string" ? node.listId : null,
      color: normalizeColor(node.color) ?? DEFAULT_COLOR,
      role: normalizeRole(node.role, node.isDone),
      ...(autoLabelId !== undefined ? { autoLabelId } : {}),
      ...(autoLabelMode !== undefined ? { autoLabelMode } : {}),
      position: { x: pos.x, y: pos.y },
    });
  }

  const edges: WorkflowEdge[] = [];
  for (const entry of record.edges) {
    if (!entry || typeof entry !== "object") continue;
    const edge = entry as Record<string, unknown>;
    if (
      typeof edge.id !== "string" ||
      typeof edge.source !== "string" ||
      typeof edge.target !== "string"
    ) {
      continue;
    }
    edges.push({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      label: typeof edge.label === "string" ? edge.label : undefined,
    });
  }

  return { version: 1, nodes, edges };
}

function normalizeColor(value: unknown): string | null {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)
    ? value
    : null;
}

function normalizeRole(value: unknown, isDone: unknown): WorkflowNodeRole {
  if (
    value === "normal" ||
    value === "done" ||
    value === "issue" ||
    value === "error"
  ) {
    return value;
  }
  return isDone === true ? "done" : "normal";
}
