"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  addEdge,
  useEdgesState,
  useNodesState,
  type Connection,
  type Edge,
  type Node,
  type NodeProps,
  type ReactFlowInstance,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  CheckCircle2,
  CircleDot,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { saveBoardWorkflow } from "@/features/boards/actions";
import { LABEL_COLORS } from "@/lib/covers";
import { cn } from "@/lib/utils";
import {
  defaultWorkflow,
  type BoardWorkflow,
  type WorkflowList,
  type WorkflowNode,
  type WorkflowNodeKind,
} from "@/lib/workflow";

type FlowNodeData = {
  label: string;
  kind: WorkflowNodeKind;
  listId: string | null;
  color: string;
  isDone: boolean;
};

type FlowNode = Node<FlowNodeData, "workflow">;

const nodeTypes = { workflow: WorkflowFlowNode };

function WorkflowFlowNode({ data, selected }: NodeProps<FlowNode>) {
  return (
    <div
      className={cn(
        "min-w-[176px] rounded-xl border bg-card px-3 py-2.5 text-card-foreground shadow-sm transition-shadow",
        selected && "ring-2 ring-ring",
        data.isDone && "border-emerald-500/50",
      )}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!size-2.5 !border-0 !bg-muted-foreground"
      />
      <div className="flex items-center gap-2">
        <span
          className="size-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: data.color }}
        />
        <span className="min-w-0 flex-1 truncate text-sm font-medium">
          {data.label}
        </span>
        {data.isDone && (
          <CheckCircle2 className="size-3.5 shrink-0 text-emerald-500" />
        )}
      </div>
      <div className="mt-1 flex items-center gap-1.5 text-[10px] text-muted-foreground">
        <CircleDot className="size-2.5" />
        {data.kind === "list" ? "Board column" : "Custom status"}
      </div>
      <Handle
        type="source"
        position={Position.Right}
        className="!size-2.5 !border-0 !bg-muted-foreground"
      />
    </div>
  );
}

function toFlowNodes(workflow: BoardWorkflow): FlowNode[] {
  return workflow.nodes.map((node) => ({
    id: node.id,
    type: "workflow",
    position: node.position,
    data: {
      label: node.label,
      kind: node.kind,
      listId: node.listId,
      color: node.color,
      isDone: node.isDone,
    },
    deletable: node.kind === "status",
  }));
}

function toFlowEdges(workflow: BoardWorkflow): Edge[] {
  return workflow.edges.map((edge) => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    label: edge.label,
    markerEnd: { type: MarkerType.ArrowClosed },
    style: { strokeWidth: 1.5 },
  }));
}

function serialize(
  nodes: FlowNode[],
  edges: Edge[],
): BoardWorkflow {
  return {
    version: 1,
    nodes: nodes.map(
      (node): WorkflowNode => ({
        id: node.id,
        label: node.data.label,
        kind: node.data.kind,
        listId: node.data.listId,
        color: node.data.color,
        isDone: node.data.isDone,
        position: node.position,
      }),
    ),
    edges: edges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      ...(typeof edge.label === "string" && edge.label
        ? { label: edge.label }
        : {}),
    })),
  };
}

export function BoardFlowDialog({
  boardId,
  lists,
  workflow,
  open,
  onOpenChange,
}: {
  boardId: string;
  lists: WorkflowList[];
  workflow: BoardWorkflow;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const flowRef = useRef<ReactFlowInstance<FlowNode, Edge> | null>(null);

  useEffect(() => {
    if (!open) return;
    setNodes(toFlowNodes(workflow));
    setEdges(toFlowEdges(workflow));
    setSelectedNodeId(null);
    const frame = requestAnimationFrame(() => {
      flowRef.current?.fitView({ padding: 0.24, duration: 200 });
    });
    const timer = window.setTimeout(() => {
      flowRef.current?.fitView({ padding: 0.24, duration: 200 });
    }, 180);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [open, workflow, setNodes, setEdges]);

  const selectedNode = useMemo(
    () => nodes.find((node) => node.id === selectedNodeId) ?? null,
    [nodes, selectedNodeId],
  );

  function updateSelected(patch: Partial<FlowNodeData>) {
    if (!selectedNode) return;
    setNodes((current) =>
      current.map((node) =>
        node.id === selectedNode.id
          ? { ...node, data: { ...node.data, ...patch } }
          : node,
      ),
    );
  }

  function setDone(node: FlowNode) {
    setNodes((current) =>
      current.map((entry) => ({
        ...entry,
        data: {
          ...entry.data,
          isDone: entry.id === node.id ? !node.data.isDone : false,
        },
      })),
    );
  }

  function addStatus() {
    const id = `status:${crypto.randomUUID()}`;
    const node: FlowNode = {
      id,
      type: "workflow",
      position: {
        x: 40 + (nodes.length % 4) * 40,
        y: 260 + Math.floor(nodes.length / 4) * 110,
      },
      data: {
        label: "New status",
        kind: "status",
        listId: null,
        color: LABEL_COLORS[0].value,
        isDone: false,
      },
      deletable: true,
    };
    setNodes((current) => [...current, node]);
    setSelectedNodeId(id);
  }

  function deleteSelected() {
    if (!selectedNode || selectedNode.data.kind !== "status") return;
    setNodes((current) =>
      current.filter((node) => node.id !== selectedNode.id),
    );
    setEdges((current) =>
      current.filter(
        (edge) =>
          edge.source !== selectedNode.id && edge.target !== selectedNode.id,
      ),
    );
    setSelectedNodeId(null);
  }

  function resetFlow() {
    const next = defaultWorkflow(lists);
    setNodes(toFlowNodes(next));
    setEdges(toFlowEdges(next));
    setSelectedNodeId(null);
  }

  function save() {
    if (nodes.length === 0) {
      toast.error("Add at least one workflow step.");
      return;
    }
    startTransition(async () => {
      const result = await saveBoardWorkflow({
        boardId,
        workflow: serialize(nodes, edges),
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Board flow updated.");
      router.refresh();
      onOpenChange(false);
    });
  }

  function onConnect(connection: Connection) {
    if (!connection.source || !connection.target) return;
    if (connection.source === connection.target) return;
    setEdges((current) => {
      if (
        current.some(
          (edge) =>
            edge.source === connection.source &&
            edge.target === connection.target,
        )
      ) {
        return current;
      }
      return addEdge(
        {
          ...connection,
          id: `edge:${connection.source}->${connection.target}`,
          markerEnd: { type: MarkerType.ArrowClosed },
          style: { strokeWidth: 1.5 },
        },
        current,
      );
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="h-[min(92dvh,820px)] w-[calc(100vw-1rem)] gap-0 overflow-hidden p-0 sm:max-w-[1180px]">
        <DialogHeader className="border-b border-border/70 px-5 py-4">
          <DialogTitle>Board flow</DialogTitle>
          <DialogDescription>
            Drag steps, connect the arrows, and add custom statuses like
            Question or Pending. The card action follows this graph.
          </DialogDescription>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
          <div className="relative min-h-[380px] flex-1 bg-background">
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              onInit={(instance) => {
                flowRef.current = instance;
              }}
              onNodeClick={(_, node) => setSelectedNodeId(node.id)}
              onPaneClick={() => setSelectedNodeId(null)}
              fitView
              fitViewOptions={{ padding: 0.3 }}
              defaultEdgeOptions={{
                markerEnd: { type: MarkerType.ArrowClosed },
                style: { strokeWidth: 1.5 },
              }}
              proOptions={{ hideAttribution: true }}
            >
              <Background color="var(--border)" gap={20} size={1} />
              <Controls showInteractive={false} />
              <MiniMap
                nodeColor={(node) =>
                  (node.data as FlowNodeData).color ?? "var(--muted)"
                }
                maskColor="var(--background)"
                className="!bg-card"
              />
            </ReactFlow>

            <div className="absolute top-3 left-3 z-10 flex gap-2">
              <Button size="sm" onClick={addStatus}>
                <Plus className="size-4" />
                Add status
              </Button>
              <Button variant="outline" size="sm" onClick={resetFlow}>
                <RotateCcw className="size-4" />
                Reset
              </Button>
            </div>
          </div>

          <aside className="w-full shrink-0 border-t border-border/70 p-4 lg:w-80 lg:border-t-0 lg:border-l">
            {selectedNode ? (
              <div className="space-y-5">
                <div>
                  <p className="text-sm font-medium">Step settings</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {selectedNode.data.kind === "list"
                      ? "This step is linked to a board column."
                      : "Custom statuses stay on the card without moving it between columns."}
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="workflow-node-label">Label</Label>
                  <Input
                    id="workflow-node-label"
                    value={selectedNode.data.label}
                    maxLength={80}
                    disabled={selectedNode.data.kind === "list"}
                    onChange={(event) =>
                      updateSelected({ label: event.target.value })
                    }
                  />
                </div>

                <div className="space-y-2">
                  <Label>Color</Label>
                  <div className="flex flex-wrap gap-2">
                    {LABEL_COLORS.map((color) => (
                      <button
                        key={color.value}
                        type="button"
                        aria-label={color.name}
                        aria-pressed={
                          selectedNode.data.color === color.value
                        }
                        onClick={() => updateSelected({ color: color.value })}
                        className={cn(
                          "size-7 rounded-full border-2 transition-transform hover:scale-105",
                          selectedNode.data.color === color.value
                            ? "border-foreground"
                            : "border-transparent",
                        )}
                        style={{ backgroundColor: color.value }}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 rounded-lg border border-border/70 px-3 py-2.5">
                  <div>
                    <p className="text-sm font-medium">Done step</p>
                    <p className="text-xs text-muted-foreground">
                      Reaching this step completes the card.
                    </p>
                  </div>
                  <Switch
                    checked={selectedNode.data.isDone}
                    onCheckedChange={() => setDone(selectedNode)}
                    aria-label="Mark this step as done"
                  />
                </div>

                {selectedNode.data.kind === "status" && (
                  <Button
                    variant="destructive"
                    size="sm"
                    className="w-full"
                    onClick={deleteSelected}
                  >
                    <Trash2 className="size-4" />
                    Delete status
                  </Button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm font-medium">Select a step</p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Click a step to edit it. Drag from a right handle to another
                  step&apos;s left handle to create the next action.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={addStatus}
                >
                  <Plus className="size-4" />
                  Add a status step
                </Button>
              </div>
            )}
          </aside>
        </div>

        <DialogFooter className="border-t border-border/70 px-5 py-3">
          <DialogClose asChild>
            <Button variant="outline" disabled={pending}>
              Cancel
            </Button>
          </DialogClose>
          <Button onClick={save} disabled={pending}>
            {pending ? "Saving…" : "Save flow"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
