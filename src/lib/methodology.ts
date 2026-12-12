import type { BoardMethodology } from "@prisma/client";

import type { BoardViewMode } from "@/features/boards/types";

export type MethodologyValue = BoardMethodology;

export type MethodologyListTemplate = {
  title: string;
  wipLimit?: number;
};

export type MethodologyProfile = {
  value: MethodologyValue;
  label: string;
  shortDescription: string;
  cadence: string;
  defaultView: BoardViewMode;
  views: BoardViewMode[];
  lists: MethodologyListTemplate[];
  defaultDefinitionOfDone: string;
  /** First list index that counts as active work for dependency/AC gates. */
  activeListIndex: number;
  features: {
    sprints: boolean;
    backlog: boolean;
    wipLimits: boolean;
    milestones: boolean;
    dependencies: boolean;
    acceptanceCriteria: boolean;
    milestoneLink: boolean;
  };
  guidance: string[];
};

const FLOW_VIEWS: BoardViewMode[] = [
  "board",
  "table",
  "calendar",
  "timeline",
  "dashboard",
  "map",
];

const ALL_VIEWS: BoardViewMode[] = [
  "board",
  "backlog",
  "table",
  "calendar",
  "timeline",
  "dashboard",
  "map",
];

export const METHODOLOGY_PROFILES: Record<
  MethodologyValue,
  MethodologyProfile
> = {
  KANBAN: {
    value: "KANBAN",
    label: "Kanban",
    shortDescription:
      "Continuous flow with explicit columns and hard WIP limits.",
    cadence: "Continuous flow",
    defaultView: "board",
    views: FLOW_VIEWS,
    lists: [
      { title: "Backlog" },
      { title: "Ready" },
      { title: "In Progress", wipLimit: 3 },
      { title: "Review / QA", wipLimit: 2 },
      { title: "Done" },
    ],
    defaultDefinitionOfDone:
      "Every column has clear exit criteria. Work is pulled only when capacity opens.",
    activeListIndex: 2,
    features: {
      sprints: false,
      backlog: false,
      wipLimits: true,
      milestones: false,
      dependencies: true,
      acceptanceCriteria: false,
      milestoneLink: false,
    },
    guidance: [
      "Respect WIP limits; moves into a full column are blocked.",
      "Prioritize continuously at the top of Ready.",
      "No sprints: lead time and throughput are the planning signals.",
    ],
  },
  SCRUM: {
    value: "SCRUM",
    label: "Scrum",
    shortDescription:
      "Fixed sprints, a prioritized product backlog, and a protected Sprint Goal.",
    cadence: "Fixed sprints",
    defaultView: "board",
    views: ALL_VIEWS,
    lists: [
      { title: "To Do" },
      { title: "In Progress" },
      { title: "Review" },
      { title: "Done" },
    ],
    defaultDefinitionOfDone:
      "The Increment is usable, integrated, and meets the Sprint Goal.",
    activeListIndex: 1,
    features: {
      sprints: true,
      backlog: true,
      wipLimits: false,
      milestones: false,
      dependencies: true,
      acceptanceCriteria: false,
      milestoneLink: false,
    },
    guidance: [
      "Plan in sprints and protect the Sprint Goal once started.",
      "Adding cards to an active sprint records a scope-change audit event.",
      "Unfinished cards return to the Product Backlog when a sprint closes.",
    ],
  },
  SCRUMBAN: {
    value: "SCRUMBAN",
    label: "Scrumban",
    shortDescription:
      "Rolling planning cadence with Scrum artifacts and strict flow limits.",
    cadence: "Rolling cadence",
    defaultView: "board",
    views: ALL_VIEWS,
    lists: [
      { title: "Backlog" },
      { title: "Ready" },
      { title: "In Progress", wipLimit: 3 },
      { title: "Review", wipLimit: 2 },
      { title: "Done" },
    ],
    defaultDefinitionOfDone:
      "WIP limits are respected and work is pulled just in time against the current goal.",
    activeListIndex: 2,
    features: {
      sprints: true,
      backlog: true,
      wipLimits: true,
      milestones: false,
      dependencies: true,
      acceptanceCriteria: false,
      milestoneLink: false,
    },
    guidance: [
      "Enforce WIP limits while keeping sprint planning lightweight.",
      "Pull work on demand instead of assigning the whole sprint up front.",
      "Replenish Ready when the queue drops below its working threshold.",
    ],
  },
  AGILE: {
    value: "AGILE",
    label: "Agile / XP",
    shortDescription:
      "Short iterations, user stories, acceptance criteria, and velocity.",
    cadence: "Short iterations",
    defaultView: "board",
    views: ALL_VIEWS,
    lists: [
      { title: "Backlog" },
      { title: "Ready" },
      { title: "In Progress" },
      { title: "Review" },
      { title: "Done" },
    ],
    defaultDefinitionOfDone:
      "Acceptance criteria are met, automated tests pass, and the increment is shippable.",
    activeListIndex: 2,
    features: {
      sprints: true,
      backlog: true,
      wipLimits: false,
      milestones: false,
      dependencies: true,
      acceptanceCriteria: true,
      milestoneLink: false,
    },
    guidance: [
      "Frame work as small user stories with explicit acceptance criteria.",
      "Add acceptance criteria before moving a story into active work.",
      "Estimate relatively and cap iteration scope by historical velocity.",
    ],
  },
  WATERFALL: {
    value: "WATERFALL",
    label: "Waterfall",
    shortDescription:
      "Sequential phases, formal gates, dependencies, and milestone sign-offs.",
    cadence: "Sequential phases",
    defaultView: "timeline",
    views: ["board", "table", "calendar", "timeline", "dashboard"],
    lists: [
      { title: "Requirements & Specification" },
      { title: "System & Architecture Design" },
      { title: "Implementation / Build" },
      { title: "Verification / QA Testing" },
      { title: "Deployment & Maintenance" },
    ],
    defaultDefinitionOfDone:
      "Each phase is signed off before the next phase begins.",
    activeListIndex: 1,
    features: {
      sprints: false,
      backlog: false,
      wipLimits: false,
      milestones: true,
      dependencies: true,
      acceptanceCriteria: false,
      milestoneLink: false,
    },
    guidance: [
      "Phases run in order; downstream work waits for phase gates.",
      "Incomplete blockers prevent cards from advancing.",
      "Post-sign-off changes belong in a formal change request.",
    ],
  },
  HYBRID: {
    value: "HYBRID",
    label: "Hybrid",
    shortDescription:
      "Milestone windows over a visual flow board with recommended WIP limits.",
    cadence: "Milestone windows",
    defaultView: "timeline",
    views: ["board", "table", "calendar", "timeline", "dashboard", "map"],
    lists: [
      { title: "Backlog" },
      { title: "Ready" },
      { title: "In Progress", wipLimit: 3 },
      { title: "Review", wipLimit: 2 },
      { title: "Done" },
    ],
    defaultDefinitionOfDone:
      "The task is complete and its linked milestone remains on track.",
    activeListIndex: 2,
    features: {
      sprints: false,
      backlog: false,
      wipLimits: true,
      milestones: true,
      dependencies: true,
      acceptanceCriteria: false,
      milestoneLink: true,
    },
    guidance: [
      "Link every task to a milestone before moving it into active work.",
      "Keep day-to-day flow flexible inside the milestone window.",
      "Watch milestone slippage when cycle time starts to climb.",
    ],
  },
};

export function methodologyProfile(value: string): MethodologyProfile {
  return (
    METHODOLOGY_PROFILES[value as MethodologyValue] ??
    METHODOLOGY_PROFILES.KANBAN
  );
}

export function methodologyLabel(value: string) {
  return methodologyProfile(value).label;
}

export function resolveBoardView(
  value: string | undefined,
  methodology: string,
): BoardViewMode {
  const profile = methodologyProfile(methodology);
  if (value && profile.views.includes(value as BoardViewMode)) {
    return value as BoardViewMode;
  }
  return profile.defaultView;
}
