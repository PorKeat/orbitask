import { LABEL_COLORS } from "@/lib/covers";
import {
  builtInStepType,
  compatibilityRoleForStepType,
  resolveStepTypeDefinition,
  stepTypeDefaultLabel,
  type CustomStepTypeRecord,
  type WorkflowStepType,
} from "@/lib/step-types";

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
  /**
   * For custom status steps: mirror the linked auto label's name and color as
   * the step identity. List steps always stay driven by their board column.
   */
  useLabelAsStep?: boolean;
  /** Built-in preset id or a board custom step type id. */
  stepTypeId?: string;
  /**
   * Resolved step type attached in memory by normalizeWorkflow. Never stored
   * directly in the workflow JSON.
   */
  stepType?: WorkflowStepType;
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

export function defaultWorkflowLabelForNode(
  node: Pick<WorkflowNode, "role" | "stepTypeId" | "stepType">,
): DefaultWorkflowLabel | null {
  if (node.stepType) return stepTypeDefaultLabel(node.stepType);
  if (node.stepTypeId) {
    const builtIn = builtInStepType(node.stepTypeId);
    return builtIn ? stepTypeDefaultLabel(builtIn) : null;
  }
  return defaultWorkflowLabelForRole(node.role);
}

/**
 * Validate flow label references against the board labels and enforce linked
 * step names/colors for custom statuses that use a label as their identity.
 */
export function syncWorkflowLabelLinks(
  workflow: BoardWorkflow,
  labels: WorkflowLabelLike[],
): BoardWorkflow {
  const labelById = new Map(labels.map((label) => [label.id, label]));
  let changed = false;
  const nodes = workflow.nodes.map((node) => {
    const label =
      typeof node.autoLabelId === "string"
        ? (labelById.get(node.autoLabelId) ?? null)
        : null;
    const invalidAutoLabelId =
      typeof node.autoLabelId === "string" && label === null;

    if (node.kind === "status" && node.useLabelAsStep && label) {
      if (
        node.autoLabelId === label.id &&
        node.label === label.name &&
        node.color === label.color
      ) {
        return node;
      }
      changed = true;
      return {
        ...node,
        autoLabelId: label.id,
        label: label.name,
        color: label.color,
        useLabelAsStep: true,
      };
    }

    if (!invalidAutoLabelId && node.useLabelAsStep === undefined) {
      return node;
    }
    changed = true;
    const next = { ...node };
    delete next.useLabelAsStep;
    if (invalidAutoLabelId) next.autoLabelId = null;
    return next;
  });
  return changed ? { ...workflow, nodes } : workflow;
}

/**
 * Propagate a renamed/recolored label into custom status steps that use it as
 * their identity. Returns null if the persisted workflow cannot be parsed.
 */
export function updateLinkedWorkflowLabel(
  raw: unknown,
  labelId: string,
  label: { name: string; color: string },
): { workflow: BoardWorkflow; changed: boolean } | null {
  const workflow = parseWorkflow(raw);
  if (!workflow) return null;
  let changed = false;
  const nodes = workflow.nodes.map((node) => {
    if (
      node.kind !== "status" ||
      node.useLabelAsStep !== true ||
      node.autoLabelId !== labelId
    ) {
      return node;
    }
    if (node.label === label.name && node.color === label.color) return node;
    changed = true;
    return { ...node, label: label.name, color: label.color };
  });
  return {
    workflow: changed ? { ...workflow, nodes } : workflow,
    changed,
  };
}

/**
 * Remove a deleted label reference from every workflow step on the board while
 * keeping the step's last known name/color as a safe fallback.
 */
export function clearWorkflowLabelReference(
  raw: unknown,
  labelId: string,
): { workflow: BoardWorkflow; changed: boolean } | null {
  const workflow = parseWorkflow(raw);
  if (!workflow) return null;
  let changed = false;
  const nodes = workflow.nodes.map((node) => {
    if (node.autoLabelId !== labelId) return node;
    changed = true;
    const next = { ...node, autoLabelId: null };
    delete next.useLabelAsStep;
    return next;
  });
  return {
    workflow: changed ? { ...workflow, nodes } : workflow,
    changed,
  };
}

export function resolveWorkflowNodeAutoLabel(
  node: Pick<WorkflowNode, "role" | "autoLabelId" | "stepTypeId" | "stepType">,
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
  const fallback = defaultWorkflowLabelForNode(node);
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
  const nodes: WorkflowNode[] = lists.map((list, index) => {
    const isDone = index === lists.length - 1;
    const stepTypeId = isDone ? "done" : "standard";
    return {
      id: listWorkflowNodeId(list.id),
      label: list.title,
      kind: "list" as const,
      listId: list.id,
      color: normalizeColor(list.color) ?? DEFAULT_COLOR,
      role: isDone ? "done" : "normal",
      stepTypeId,
      stepType: builtInStepType(stepTypeId) ?? undefined,
      position: { x: index * NODE_GAP, y: 40 },
    };
  });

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
  customStepTypes: readonly CustomStepTypeRecord[] = [],
): BoardWorkflow {
  const parsed = parseWorkflow(raw);
  if (!parsed) return defaultWorkflow(lists);

  const hasExplicitStepTypes = parsed.nodes.some((node) =>
    Boolean(node.stepTypeId),
  );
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

  // Legacy workflows predate custom step types and expected exactly one Done
  // step with the final list as a fallback. New workflows store explicit step
  // types and can have zero or many completing steps.
  if (!hasExplicitStepTypes) {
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
  }

  for (const node of nodes) {
    const resolved = resolveStepTypeDefinition(node, customStepTypes);
    if (!node.stepTypeId) node.stepTypeId = resolved.id;
    node.stepType = resolved;
    node.role = compatibilityRoleForStepType(resolved);
  }

  return { version: 1, nodes, edges };
}

/**
 * Strip derived runtime step type definitions before persisting the workflow.
 */
export function serializeWorkflowForStorage(
  workflow: BoardWorkflow,
): BoardWorkflow {
  return {
    version: 1,
    nodes: workflow.nodes.map((node) => ({
      id: node.id,
      label: node.label,
      kind: node.kind,
      listId: node.listId,
      color: node.color,
      role: node.role,
      ...(node.autoLabelId !== undefined
        ? { autoLabelId: node.autoLabelId }
        : {}),
      ...(node.autoLabelMode !== undefined
        ? { autoLabelMode: node.autoLabelMode }
        : {}),
      ...(node.useLabelAsStep ? { useLabelAsStep: true } : {}),
      ...(node.stepTypeId ? { stepTypeId: node.stepTypeId } : {}),
      position: node.position,
    })),
    edges: workflow.edges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      ...(edge.label ? { label: edge.label } : {}),
    })),
  };
}

export function workflowReferencesStepType(
  raw: unknown,
  stepTypeId: string,
): boolean {
  const workflow = parseWorkflow(raw);
  if (!workflow) return false;
  return workflow.nodes.some((node) => node.stepTypeId === stepTypeId);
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
    const useLabelAsStep =
      node.useLabelAsStep === true ? true : undefined;
    const stepTypeId =
      typeof node.stepTypeId === "string" && node.stepTypeId.length > 0
        ? node.stepTypeId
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
      ...(useLabelAsStep ? { useLabelAsStep: true } : {}),
      ...(stepTypeId ? { stepTypeId } : {}),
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
