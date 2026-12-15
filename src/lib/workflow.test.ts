import { describe, expect, it } from "vitest";

import {
  DEFAULT_BOARD_LABELS,
  cardWorkflowNode,
  defaultWorkflow,
  normalizeWorkflow,
  outgoingTransitions,
  resolveWorkflowNodeAutoLabel,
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
