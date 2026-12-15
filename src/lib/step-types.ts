export const STEP_TYPE_ICON_OPTIONS = [
  { id: "circle-dot", label: "Standard" },
  { id: "check-circle", label: "Check" },
  { id: "alert-circle", label: "Alert" },
  { id: "alert-octagon", label: "Error" },
  { id: "ban", label: "Blocked" },
  { id: "clock", label: "Waiting" },
  { id: "flag", label: "Flag" },
  { id: "star", label: "Star" },
  { id: "sparkles", label: "Sparkles" },
  { id: "thumbs-up", label: "Approved" },
  { id: "package", label: "Package" },
  { id: "rocket", label: "Launch" },
  { id: "wrench", label: "Build" },
  { id: "message", label: "Discussion" },
  { id: "eye", label: "Review" },
  { id: "pause", label: "Paused" },
] as const;

export type StepTypeIconId = (typeof STEP_TYPE_ICON_OPTIONS)[number]["id"];

export type StepTypeBehaviors = {
  completesCard: boolean;
  showBadge: boolean;
  lockCards: boolean;
};

export const DEFAULT_STEP_TYPE_BEHAVIORS: StepTypeBehaviors = {
  completesCard: false,
  showBadge: true,
  lockCards: false,
};

export const STEP_TYPE_BEHAVIOR_OPTIONS = [
  {
    key: "completesCard",
    label: "Complete card when moved here",
    description:
      "Marks the card complete (tick). Moving it out of this step reopens it.",
  },
  {
    key: "showBadge",
    label: "Show status badge on cards",
    description: "Shows this step as a status badge on cards in the step.",
  },
  {
    key: "lockCards",
    label: "Lock cards in this step",
    description:
      "Prevents cards from being moved out of this step until the behavior is turned off.",
  },
] as const satisfies ReadonlyArray<{
  key: keyof StepTypeBehaviors;
  label: string;
  description: string;
}>;

export type BuiltInStepTypeId =
  | "standard"
  | "done"
  | "issue"
  | "blocked"
  | "error";

export type WorkflowStepType = {
  id: string;
  name: string;
  description: string;
  icon: StepTypeIconId;
  color: string;
  behaviors: StepTypeBehaviors;
  builtIn: boolean;
};

export type CustomStepTypeRecord = {
  id: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  behaviors?: unknown;
};

export const BUILTIN_STEP_TYPES: readonly WorkflowStepType[] = [
  {
    id: "standard",
    name: "Standard",
    description: "A regular hand-off step.",
    icon: "circle-dot",
    color: "#3B82F6",
    behaviors: {
      completesCard: false,
      showBadge: true,
      lockCards: false,
    },
    builtIn: true,
  },
  {
    id: "done",
    name: "Done",
    description: "Completes the card. Moving it out reopens it.",
    icon: "check-circle",
    color: "#16A34A",
    behaviors: {
      completesCard: true,
      showBadge: true,
      lockCards: false,
    },
    builtIn: true,
  },
  {
    id: "issue",
    name: "Issue",
    description: "Flags a problem without completing.",
    icon: "alert-circle",
    color: "#F59E0B",
    behaviors: {
      completesCard: false,
      showBadge: true,
      lockCards: false,
    },
    builtIn: true,
  },
  {
    id: "blocked",
    name: "Blocked",
    description: "Waiting on something before work can continue.",
    icon: "ban",
    color: "#F97316",
    behaviors: {
      completesCard: false,
      showBadge: true,
      lockCards: false,
    },
    builtIn: true,
  },
  {
    id: "error",
    name: "Error",
    description: "Flags a failed step.",
    icon: "alert-octagon",
    color: "#EF4444",
    behaviors: {
      completesCard: false,
      showBadge: true,
      lockCards: false,
    },
    builtIn: true,
  },
];

const BUILTIN_BY_ID = new Map(
  BUILTIN_STEP_TYPES.map((stepType) => [stepType.id, stepType]),
);

const ICON_IDS = new Set<string>(
  STEP_TYPE_ICON_OPTIONS.map((option) => option.id),
);

export function normalizeStepTypeIcon(value: unknown): StepTypeIconId {
  return typeof value === "string" && ICON_IDS.has(value)
    ? (value as StepTypeIconId)
    : "circle-dot";
}

export function normalizeStepTypeColor(value: unknown): string {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)
    ? value
    : "#3B82F6";
}

export function normalizeStepTypeBehaviors(value: unknown): StepTypeBehaviors {
  if (!value || typeof value !== "object") {
    return { ...DEFAULT_STEP_TYPE_BEHAVIORS };
  }
  const record = value as Record<string, unknown>;
  return {
    completesCard: record.completesCard === true,
    showBadge:
      typeof record.showBadge === "boolean"
        ? record.showBadge
        : DEFAULT_STEP_TYPE_BEHAVIORS.showBadge,
    lockCards: record.lockCards === true,
  };
}

export function toWorkflowStepType(
  record: CustomStepTypeRecord,
): WorkflowStepType {
  return {
    id: record.id,
    name: record.name,
    description: record.description,
    icon: normalizeStepTypeIcon(record.icon),
    color: normalizeStepTypeColor(record.color),
    behaviors: normalizeStepTypeBehaviors(record.behaviors),
    builtIn: false,
  };
}

export function builtInStepType(id: string): WorkflowStepType | null {
  return BUILTIN_BY_ID.get(id) ?? null;
}

export function resolveStepTypeDefinition(
  node: {
    role?: string | null;
    stepTypeId?: string | null;
    stepType?: WorkflowStepType | null;
  },
  customTypes: readonly CustomStepTypeRecord[] = [],
): WorkflowStepType {
  if (node.stepType) return node.stepType;
  if (node.stepTypeId) {
    const builtIn = BUILTIN_BY_ID.get(node.stepTypeId);
    if (builtIn) return builtIn;
    const custom = customTypes.find((type) => type.id === node.stepTypeId);
    if (custom) return toWorkflowStepType(custom);
  }
  const role = node.role === "done" || node.role === "issue" || node.role === "error"
    ? node.role
    : "standard";
  return BUILTIN_BY_ID.get(role) ?? BUILTIN_STEP_TYPES[0];
}

export function resolveStepTypeIdForNode(
  node: { role?: string | null; stepTypeId?: string | null },
  customTypes: readonly CustomStepTypeRecord[] = [],
) {
  return resolveStepTypeDefinition(node, customTypes).id;
}

export function compatibilityRoleForStepType(
  stepType: WorkflowStepType,
): "normal" | "done" | "issue" | "error" {
  if (stepType.builtIn) {
    if (stepType.id === "done") return "done";
    if (stepType.id === "issue") return "issue";
    if (stepType.id === "error") return "error";
    return "normal";
  }
  return stepType.behaviors.completesCard ? "done" : "normal";
}

export function stepTypeDefaultLabel(
  stepType: WorkflowStepType | null | undefined,
): { name: string; color: string } | null {
  if (!stepType?.builtIn) return null;
  if (stepType.id === "done") return { name: "Done", color: "#16A34A" };
  if (stepType.id === "issue") return { name: "Issue", color: "#DC2626" };
  if (stepType.id === "blocked") return { name: "Blocked", color: "#F97316" };
  if (stepType.id === "error") return { name: "Error", color: "#B91C1C" };
  return null;
}

/**
 * Standard list columns stay visually clean, while custom status steps always
 * show their chip when showBadge is enabled. Non-standard step types render a
 * badge on cards regardless of whether they are list or status steps.
 */
export function stepTypeShowsCardBadge(node: {
  kind?: "list" | "status";
  role?: string | null;
  stepTypeId?: string | null;
  stepType?: WorkflowStepType;
}): boolean {
  const stepType =
    node.stepType ?? resolveStepTypeDefinition(node);
  if (!stepType.behaviors.showBadge) return false;
  if (node.kind === "status") return true;
  return stepType.id !== "standard";
}
