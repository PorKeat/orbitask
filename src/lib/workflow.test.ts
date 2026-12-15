import { describe, expect, it } from "vitest";

import {
  DEFAULT_BOARD_LABELS,
  cardWorkflowNode,
  clearWorkflowLabelReference,
  defaultWorkflow,
  normalizeWorkflow,
  outgoingTransitions,
  resolveWorkflowNodeAutoLabel,
  serializeWorkflowForStorage,
  syncWorkflowLabelLinks,
  updateLinkedWorkflowLabel,
  workflowReferencesStepType,
  type BoardWorkflow,
} from "@/lib/workflow";

const lists = [
  { id: "backlog", title: "Backlog", color: "#3B82F6" },
  { id: "doing", title: "Doing", color: "#F59E0B" },
  { id: "done", title: "Done", color: "#22C55E" },
];

describe("board workflow", () => {
  it("builds a sequential methodology flow", () => {
    const workflow = defaultWorkflow(lists);
    expect(workflow.nodes.map((node) => node.label)).toEqual([
      "Backlog",
      "Doing",
      "Done",
    ]);
    expect(workflow.edges).toHaveLength(2);
    expect(workflow.nodes.at(-1)?.role).toBe("done");
  });

  it("adds missing columns and removes orphan list nodes", () => {
    const workflow = normalizeWorkflow(
      {
        version: 1,
        nodes: [
          {
            id: "list:old",
            label: "Old column",
            kind: "list",
            listId: "old",
            color: "#3B82F6",
            isDone: false,
            position: { x: 0, y: 0 },
          },
          {
            id: "status:question",
            label: "Question",
            kind: "status",
            listId: null,
            color: "#EC4899",
            isDone: false,
            position: { x: 200, y: 120 },
          },
        ],
        edges: [],
      },
      lists,
    );

    expect(workflow.nodes.some((node) => node.listId === "old")).toBe(false);
    expect(workflow.nodes.some((node) => node.id === "status:question")).toBe(
      true,
    );
    expect(workflow.nodes.filter((node) => node.kind === "list")).toHaveLength(3);
    expect(workflow.nodes.filter((node) => node.role === "done")).toHaveLength(1);
  });

  it("preserves issue and error roles while keeping one done step", () => {
    const workflow = normalizeWorkflow(
      {
        version: 1,
        nodes: [
          {
            id: "list:done",
            label: "Done",
            kind: "list",
            listId: "done",
            color: "#22C55E",
            isDone: true,
            position: { x: 480, y: 0 },
          },
          {
            id: "status:issue",
            label: "Issue",
            kind: "status",
            listId: null,
            color: "#F59E0B",
            role: "issue",
            position: { x: 200, y: 120 },
          },
          {
            id: "status:error",
            label: "Error",
            kind: "status",
            listId: null,
            color: "#EF4444",
            role: "error",
            position: { x: 200, y: 220 },
          },
        ],
        edges: [],
      },
      lists,
    );

    expect(workflow.nodes.find((node) => node.id === "status:issue")?.role).toBe(
      "issue",
    );
    expect(workflow.nodes.find((node) => node.id === "status:error")?.role).toBe(
      "error",
    );
    expect(workflow.nodes.find((node) => node.id === "list:done")?.role).toBe(
      "done",
    );
    expect(workflow.nodes.filter((node) => node.role === "done")).toHaveLength(1);
  });

  it("preserves auto-label overrides and exposes focused default labels", () => {
    expect(DEFAULT_BOARD_LABELS.map((label) => label.name)).toEqual([
      "Issue",
      "Done",
      "Planning",
      "Info",
    ]);

    expect(
      resolveWorkflowNodeAutoLabel({ role: "done" }, []),
    ).toMatchObject({ name: "Done", isDefault: true });
    expect(
      resolveWorkflowNodeAutoLabel({ role: "issue" }, []),
    ).toMatchObject({ name: "Issue", isDefault: true });
    expect(resolveWorkflowNodeAutoLabel({ role: "normal" }, [])).toBeNull();
    expect(
      resolveWorkflowNodeAutoLabel(
        { role: "done", autoLabelId: null },
        [],
      ),
    ).toBeNull();
    expect(
      resolveWorkflowNodeAutoLabel(
        { role: "normal", autoLabelId: "planning-label" },
        [{ id: "planning-label", name: "Planning", color: "#2563EB" }],
      ),
    ).toEqual({
      id: "planning-label",
      name: "Planning",
      color: "#2563EB",
      isDefault: false,
    });

    const workflow = normalizeWorkflow(
      {
        version: 1,
        nodes: [
          {
            id: "list:backlog",
            label: "Backlog",
            kind: "list",
            listId: "backlog",
            color: "#3B82F6",
            role: "normal",
            autoLabelId: "planning-label",
            autoLabelMode: "replace",
            position: { x: 0, y: 0 },
          },
          {
            id: "list:done",
            label: "Done",
            kind: "list",
            listId: "done",
            color: "#22C55E",
            role: "done",
            autoLabelId: null,
            autoLabelMode: "keep",
            position: { x: 240, y: 0 },
          },
        ],
        edges: [],
      },
      lists,
    );
    expect(
      workflow.nodes.find((node) => node.id === "list:backlog")?.autoLabelId,
    ).toBe("planning-label");
    expect(
      workflow.nodes.find((node) => node.id === "list:backlog")?.autoLabelMode,
    ).toBe("replace");
    expect(
      workflow.nodes.find((node) => node.id === "list:done")?.autoLabelId,
    ).toBeNull();
    expect(
      workflow.nodes.find((node) => node.id === "list:done")?.autoLabelMode,
    ).toBe("keep");
  });

  it("syncs linked label identity for statuses and cleans stale links", () => {
    const workflow: BoardWorkflow = {
      version: 1,
      nodes: [
        {
          id: "status:info",
          label: "Old info",
          kind: "status",
          listId: null,
          color: "#000000",
          role: "normal",
          autoLabelId: "label-info",
          useLabelAsStep: true,
          position: { x: 0, y: 0 },
        },
        {
          id: "list:backlog",
          label: "Backlog",
          kind: "list",
          listId: "backlog",
          color: "#3B82F6",
          role: "normal",
          autoLabelId: "label-info",
          useLabelAsStep: true,
          position: { x: 240, y: 0 },
        },
        {
          id: "status:stale",
          label: "Stale status",
          kind: "status",
          listId: null,
          color: "#111111",
          role: "normal",
          autoLabelId: "missing-label",
          useLabelAsStep: true,
          position: { x: 0, y: 100 },
        },
      ],
      edges: [],
    };

    const synced = syncWorkflowLabelLinks(workflow, [
      { id: "label-info", name: "Info", color: "#0891B2" },
    ]);
    const info = synced.nodes.find((node) => node.id === "status:info");
    expect(info).toMatchObject({
      label: "Info",
      color: "#0891B2",
      autoLabelId: "label-info",
      useLabelAsStep: true,
    });
    const list = synced.nodes.find((node) => node.id === "list:backlog");
    expect(list).toMatchObject({
      label: "Backlog",
      color: "#3B82F6",
      autoLabelId: "label-info",
    });
    expect(list?.useLabelAsStep).toBeUndefined();
    const stale = synced.nodes.find((node) => node.id === "status:stale");
    expect(stale?.autoLabelId).toBeNull();
    expect(stale?.useLabelAsStep).toBeUndefined();
  });

  it("propagates label renames/recolors and clears deleted references", () => {
    const raw = {
      version: 1,
      nodes: [
        {
          id: "status:info",
          label: "Info",
          kind: "status",
          listId: null,
          color: "#0891B2",
          role: "normal",
          autoLabelId: "label-info",
          useLabelAsStep: true,
          position: { x: 0, y: 0 },
        },
        {
          id: "status:plain",
          label: "Plain",
          kind: "status",
          listId: null,
          color: "#000000",
          role: "normal",
          autoLabelId: "label-info",
          position: { x: 0, y: 100 },
        },
        {
          id: "list:backlog",
          label: "Backlog",
          kind: "list",
          listId: "backlog",
          color: "#3B82F6",
          role: "normal",
          autoLabelId: "label-info",
          position: { x: 240, y: 0 },
        },
      ],
      edges: [],
    };

    const renamed = updateLinkedWorkflowLabel(raw, "label-info", {
      name: "Live Info",
      color: "#A855F7",
    });
    expect(renamed?.changed).toBe(true);
    expect(
      renamed?.workflow.nodes.find((node) => node.id === "status:info"),
    ).toMatchObject({ label: "Live Info", color: "#A855F7" });
    expect(
      renamed?.workflow.nodes.find((node) => node.id === "status:plain"),
    ).toMatchObject({ label: "Plain", color: "#000000" });
    expect(
      renamed?.workflow.nodes.find((node) => node.id === "list:backlog"),
    ).toMatchObject({ label: "Backlog", color: "#3B82F6" });

    const unchanged = updateLinkedWorkflowLabel(
      renamed!.workflow,
      "label-info",
      { name: "Live Info", color: "#A855F7" },
    );
    expect(unchanged?.changed).toBe(false);

    const cleared = clearWorkflowLabelReference(
      renamed!.workflow,
      "label-info",
    );
    expect(cleared?.changed).toBe(true);
    for (const node of cleared!.workflow.nodes) {
      expect(node.autoLabelId).toBeNull();
      expect(node.useLabelAsStep).toBeUndefined();
    }
    expect(
      cleared!.workflow.nodes.find((node) => node.id === "status:info"),
    ).toMatchObject({ label: "Live Info", color: "#A855F7" });
  });

  it("supports custom step types, multiple completing steps, and storage cleanup", () => {
    const customTypes = [
      {
        id: "custom-shipped",
        name: "Shipped",
        description: "Ready to ship",
        icon: "rocket",
        color: "#A855F7",
        behaviors: { completesCard: true, showBadge: true, lockCards: true },
      },
    ];
    const workflow = normalizeWorkflow(
      {
        version: 1,
        nodes: [
          {
            id: "list:backlog",
            label: "Backlog",
            kind: "list",
            listId: "backlog",
            color: "#3B82F6",
            role: "normal",
            stepTypeId: "standard",
            position: { x: 0, y: 0 },
          },
          {
            id: "list:doing",
            label: "Doing",
            kind: "list",
            listId: "doing",
            color: "#F59E0B",
            role: "done",
            stepTypeId: "done",
            position: { x: 240, y: 0 },
          },
          {
            id: "status:shipped",
            label: "Shipped",
            kind: "status",
            listId: null,
            color: "#A855F7",
            role: "done",
            stepTypeId: "custom-shipped",
            position: { x: 480, y: 0 },
          },
        ],
        edges: [],
      },
      lists,
      customTypes,
    );

    expect(workflow.nodes.filter((node) => node.role === "done")).toHaveLength(
      2,
    );
    const shipped = workflow.nodes.find((node) => node.id === "status:shipped");
    expect(shipped?.stepType).toMatchObject({
      id: "custom-shipped",
      builtIn: false,
      behaviors: { completesCard: true, lockCards: true },
    });
    expect(workflowReferencesStepType(workflow, "custom-shipped")).toBe(true);

    const stored = serializeWorkflowForStorage(workflow);
    expect(
      stored.nodes.find((node) => node.id === "status:shipped")?.stepType,
    ).toBeUndefined();
    expect(
      stored.nodes.find((node) => node.id === "status:shipped")?.stepTypeId,
    ).toBe("custom-shipped");
  });

  it("uses the saved virtual status before the list fallback", () => {
    const workflow = normalizeWorkflow(
      {
        version: 1,
        nodes: [
          {
            id: "status:question",
            label: "Question",
            kind: "status",
            listId: null,
            color: "#EC4899",
            isDone: false,
            position: { x: 0, y: 0 },
          },
        ],
        edges: [],
      },
      lists,
    );

    const node = cardWorkflowNode(workflow, {
      listId: "doing",
      workflowNodeId: "status:question",
    });
    expect(node?.label).toBe("Question");
    expect(outgoingTransitions(workflow, node!.id)).toEqual([]);
  });
});
