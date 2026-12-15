"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import {
  Background,
  BackgroundVariant,
  Handle,
  MarkerType,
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
  ArrowRight,
  Check,
  ChevronDown,
  CircleDot,
  Columns3,
  Layers,
  Maximize2,
  Minus,
  Plus,
  RotateCcw,
  Spline,
  Trash2,
  WandSparkles,
  Workflow,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { LabelColorDot } from "@/components/label-color-dot";
import { StepTypeIcon } from "@/components/step-type-icon";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ColorPicker } from "@/components/ui/color-picker";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { saveBoardWorkflow } from "@/features/boards/actions";
import type { BoardLabel, BoardStepType } from "@/features/boards/types";
import {
  createLabel,
  ensureDefaultBoardLabels,
} from "@/features/labels/actions";
import {
  STEP_TYPES_DIALOG_CLASS,
  StepTypesManager,
} from "@/features/step-types/components/step-types-dialog";
import { LABEL_COLORS } from "@/lib/covers";
import {
  BUILTIN_STEP_TYPES,
  compatibilityRoleForStepType,
  resolveStepTypeDefinition,
  stepTypeDefaultLabel,
  toWorkflowStepType,
  type WorkflowStepType,
} from "@/lib/step-types";
import { cn } from "@/lib/utils";
import {
  DEFAULT_BOARD_LABELS,
  defaultWorkflow,
  resolveWorkflowNodeAutoLabel,
  type BoardWorkflow,
  type WorkflowList,
  type WorkflowNode,
  type WorkflowNodeAutoLabelMode,
  type WorkflowNodeKind,
  type WorkflowNodeRole,
} from "@/lib/workflow";

type FlowNodeData = {
  label: string;
  kind: WorkflowNodeKind;
  listId: string | null;
  color: string;
  role: WorkflowNodeRole;
  autoLabelId?: string | null;
  autoLabelMode?: WorkflowNodeAutoLabelMode;
  useLabelAsStep?: boolean;
  stepTypeId?: string;
};

type FlowNode = Node<FlowNodeData, "workflow">;

type FlowActions = {
  select: (id: string) => void;
  setStepType: (id: string, stepTypeId: string) => void;
  delete: (id: string) => void;
  labels: BoardLabel[];
  stepTypes: BoardStepType[];
};

const FlowActionsContext = createContext<FlowActions | null>(null);

const NODE_WIDTH = 210;
const COLUMN_GAP = 236;
const ROW_GAP = 104;

const nodeTypes = { workflow: WorkflowFlowNode };

function WorkflowFlowNode({ id, data, selected }: NodeProps<FlowNode>) {
  const actions = useContext(FlowActionsContext);
  const stepType = resolveStepTypeDefinition(
    data,
    actions?.stepTypes ?? [],
  );
  const autoLabel = resolveWorkflowNodeAutoLabel(
    { ...data, stepType },
    actions?.labels ?? [],
  );
  const allTypes = [
    ...BUILTIN_STEP_TYPES,
    ...(actions?.stepTypes ?? []).map(toWorkflowStepType),
  ];

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          className={cn(
            "group relative w-[210px] rounded-xl border bg-card px-3.5 py-3 text-card-foreground shadow-sm transition-[border-color,box-shadow] duration-150",
            selected
              ? "border-foreground/30 shadow-md ring-2 ring-ring/25"
              : "border-border/80 hover:border-foreground/20 hover:shadow-md",
          )}
        >
          <Handle
            type="target"
            position={Position.Left}
            title="Drop a connection here"
            className="workflow-port !size-3 !rounded-full !border-2 !border-background !bg-muted-foreground transition-transform hover:!scale-125 hover:!bg-brand"
          />
          <div className="flex items-center gap-2">
            <LabelColorDot color={data.color} />
            <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">
              {data.label}
            </span>
            {stepType.id !== "standard" && (
              <span style={{ color: stepType.color }}>
                <StepTypeIcon icon={stepType.icon} />
              </span>
            )}
          </div>
          <div className="mt-1.5 flex items-center gap-1.5 text-[10px] text-muted-foreground">
            {data.kind === "list" ? (
              <Columns3 className="size-3" />
            ) : (
              <CircleDot className="size-3" />
            )}
            {data.kind === "list" ? "Board column" : "Custom status"}
            {(!stepType.builtIn || stepType.id !== "standard") && (
              <span
                className="ml-auto font-medium"
                style={{ color: stepType.color }}
              >
                {stepType.name}
              </span>
            )}
          </div>
          {autoLabel && (
            <div className="mt-1.5 flex items-center gap-1.5 text-[10px] text-muted-foreground">
              <LabelColorDot color={autoLabel.color} />
              <span className="truncate">Label: {autoLabel.name}</span>
              {(data.useLabelAsStep ||
                data.autoLabelMode === "replace" ||
                stepType.behaviors.lockCards) && (
                <span className="ml-auto shrink-0 font-medium">
                  {[
                    data.useLabelAsStep ? "linked" : null,
                    data.autoLabelMode === "replace" ? "replace" : null,
                    stepType.behaviors.lockCards ? "locked" : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              )}
            </div>
          )}
          <Handle
            type="source"
            position={Position.Right}
            title="Drag to connect to the next step"
            className="workflow-port !size-3 !rounded-full !border-2 !border-background !bg-muted-foreground transition-transform hover:!scale-125 hover:!bg-brand"
          />
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent className="max-h-80 w-56 overflow-y-auto">
        <ContextMenuItem onSelect={() => actions?.select(id)}>
          Edit step
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuLabel>Step type</ContextMenuLabel>
        {allTypes.map((type) => {
          const selectedType = stepType.id === type.id;
          return (
            <ContextMenuItem
              key={type.id}
              onSelect={() => actions?.setStepType(id, type.id)}
            >
              <span style={{ color: type.color }}>
                <StepTypeIcon icon={type.icon} className="size-4" />
              </span>
              <span className="truncate">{type.name}</span>
              {selectedType && (
                <Check className="ml-auto size-3.5 text-muted-foreground" />
              )}
            </ContextMenuItem>
          );
        })}
        {data.kind === "status" && (
          <>
            <ContextMenuSeparator />
            <ContextMenuItem
              variant="destructive"
              onSelect={() => actions?.delete(id)}
            >
              <Trash2 className="size-4" />
              Delete step
            </ContextMenuItem>
          </>
        )}
      </ContextMenuContent>
    </ContextMenu>
  );
}

function makeEdge(source: string, target: string, label?: string): Edge {
  return {
    id: `edge:${source}->${target}`,
    source,
    target,
    type: "smoothstep",
    ...(label ? { label } : {}),
    markerEnd: {
      type: MarkerType.ArrowClosed,
      width: 16,
      height: 16,
      color: "var(--muted-foreground)",
    },
    style: { strokeWidth: 1.6 },
    labelStyle: { fill: "var(--foreground)", fontSize: 11, fontWeight: 500 },
    labelBgStyle: {
      fill: "var(--card)",
      stroke: "var(--border)",
      strokeWidth: 1,
    },
    labelBgPadding: [6, 3],
    labelBgBorderRadius: 6,
  };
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
      role: node.role,
      autoLabelId: node.autoLabelId,
      autoLabelMode: node.autoLabelMode,
      useLabelAsStep: node.useLabelAsStep,
      stepTypeId: node.stepTypeId ?? node.stepType?.id,
    },
    deletable: node.kind === "status",
  }));
}

function toFlowEdges(workflow: BoardWorkflow): Edge[] {
  return workflow.edges.map((edge) =>
    makeEdge(edge.source, edge.target, edge.label),
  );
}

function serialize(nodes: FlowNode[], edges: Edge[]): BoardWorkflow {
  return {
    version: 1,
    nodes: nodes.map(
      (node): WorkflowNode => ({
        id: node.id,
        label: node.data.label,
        kind: node.data.kind,
        listId: node.data.listId,
        color: node.data.color,
        role: node.data.role,
        ...(node.data.autoLabelId !== undefined
          ? { autoLabelId: node.data.autoLabelId }
          : {}),
        ...(node.data.autoLabelMode !== undefined
          ? { autoLabelMode: node.data.autoLabelMode }
          : {}),
        ...(node.data.useLabelAsStep ? { useLabelAsStep: true } : {}),
        ...(node.data.stepTypeId ? { stepTypeId: node.data.stepTypeId } : {}),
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

function arrangeNodes(nodes: FlowNode[], edges: Edge[]): FlowNode[] {
  const ids = new Set(nodes.map((node) => node.id));
  const outgoing = new Map<string, string[]>();
  const indegree = new Map<string, number>();

  for (const node of nodes) {
    outgoing.set(node.id, []);
    indegree.set(node.id, 0);
  }

  for (const edge of edges) {
    if (!ids.has(edge.source) || !ids.has(edge.target)) continue;
    outgoing.get(edge.source)?.push(edge.target);
    indegree.set(edge.target, (indegree.get(edge.target) ?? 0) + 1);
  }

  const depth = new Map<string, number>(nodes.map((node) => [node.id, 0]));
  const queue = nodes
    .filter((node) => (indegree.get(node.id) ?? 0) === 0)
    .map((node) => node.id);
  const visited = new Set(queue);

  for (let index = 0; index < queue.length; index += 1) {
    const id = queue[index];
    for (const target of outgoing.get(id) ?? []) {
      depth.set(
        target,
        Math.max(depth.get(target) ?? 0, (depth.get(id) ?? 0) + 1),
      );
      indegree.set(target, (indegree.get(target) ?? 0) - 1);
      if ((indegree.get(target) ?? 0) === 0 && !visited.has(target)) {
        visited.add(target);
        queue.push(target);
      }
    }
  }

  for (const node of nodes) {
    if (visited.has(node.id)) continue;
    const incomingDepth = edges
      .filter((edge) => edge.target === node.id && visited.has(edge.source))
      .map((edge) => depth.get(edge.source) ?? 0);
    depth.set(
      node.id,
      incomingDepth.length > 0 ? Math.max(...incomingDepth) + 1 : 0,
    );
  }

  const layers = new Map<number, string[]>();
  for (const node of nodes) {
    const level = depth.get(node.id) ?? 0;
    layers.set(level, [...(layers.get(level) ?? []), node.id]);
  }

  return nodes.map((node) => {
    const level = depth.get(node.id) ?? 0;
    const layer = layers.get(level) ?? [];
    const row = layer.indexOf(node.id);
    return {
      ...node,
      position: {
        x: level * COLUMN_GAP,
        y: (row - (layer.length - 1) / 2) * ROW_GAP,
      },
    };
  });
}

export function BoardFlowDialog({
  boardId,
  lists,
  labels,
  stepTypes,
  workflow,
  open,
  onOpenChange,
}: {
  boardId: string;
  lists: WorkflowList[];
  labels: BoardLabel[];
  stepTypes: BoardStepType[];
  workflow: BoardWorkflow;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [managingStepTypes, setManagingStepTypes] = useState(false);
  const [pending, startTransition] = useTransition();
  const [labelPending, startLabelTransition] = useTransition();
  const [addedLabels, setAddedLabels] = useState<BoardLabel[]>([]);
  const labelsChangedRef = useRef(false);
  const [creatingLabel, setCreatingLabel] = useState(false);
  const [newLabelName, setNewLabelName] = useState("");
  const [newLabelColor, setNewLabelColor] = useState<string>(
    LABEL_COLORS[0].value,
  );
  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [edgeMenu, setEdgeMenu] = useState<{
    x: number;
    y: number;
    edgeId: string;
  } | null>(null);
  const flowRef = useRef<ReactFlowInstance<FlowNode, Edge> | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const wasOpenRef = useRef(false);
  const workflowRef = useRef(workflow);

  useEffect(() => {
    workflowRef.current = workflow;
  }, [workflow]);

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }
    // Only hydrate when the dialog opens. Realtime board refreshes while the
    // flow editor is open must not discard unsaved node/edge edits.
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;
    const currentWorkflow = workflowRef.current;
    setNodes(toFlowNodes(currentWorkflow));
    setEdges(toFlowEdges(currentWorkflow));
    setSelectedNodeId(null);
    const frame = requestAnimationFrame(() => {
      flowRef.current?.fitView({
        padding: "8%",
        maxZoom: 1.1,
        duration: 220,
      });
    });
    const timer = window.setTimeout(() => {
      flowRef.current?.fitView({
        padding: "8%",
        maxZoom: 1.1,
        duration: 220,
      });
    }, 320);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [open, setNodes, setEdges]);

  const boardLabels = useMemo(() => {
    const byId = new Map<string, BoardLabel>();
    for (const label of labels) byId.set(label.id, label);
    for (const label of addedLabels) byId.set(label.id, label);
    return [...byId.values()].sort((left, right) =>
      left.name.localeCompare(right.name),
    );
  }, [labels, addedLabels]);

  const selectedNode = useMemo(
    () => nodes.find((node) => node.id === selectedNodeId) ?? null,
    [nodes, selectedNodeId],
  );

  const allStepTypes = useMemo(
    () => [
      ...BUILTIN_STEP_TYPES,
      ...stepTypes.map(toWorkflowStepType),
    ],
    [stepTypes],
  );

  const selectedStepType = selectedNode
    ? resolveStepTypeDefinition(selectedNode.data, stepTypes)
    : null;
  const selectedAutoLabel = selectedNode
    ? resolveWorkflowNodeAutoLabel(
        { ...selectedNode.data, stepType: selectedStepType ?? undefined },
        boardLabels,
      )
    : null;
  const selectedLabelRecord =
    selectedNode && typeof selectedNode.data.autoLabelId === "string"
      ? (boardLabels.find(
          (label) => label.id === selectedNode.data.autoLabelId,
        ) ?? null)
      : null;
  const selectedUsesLabelAsStep = Boolean(
    selectedNode?.data.kind === "status" &&
      selectedNode.data.useLabelAsStep &&
      selectedLabelRecord,
  );
  const selectedDefaultLabel = selectedStepType
    ? stepTypeDefaultLabel(selectedStepType)
    : null;
  const selectedAutoLabelValue = !selectedNode
    ? "__none__"
    : selectedNode.data.autoLabelId === undefined
      ? "__default__"
      : selectedNode.data.autoLabelId === null
        ? "__none__"
        : boardLabels.some(
              (label) => label.id === selectedNode.data.autoLabelId,
            )
          ? selectedNode.data.autoLabelId
          : "__none__";
  const missingDefaultLabels = DEFAULT_BOARD_LABELS.filter(
    (defaultLabel) =>
      !boardLabels.some(
        (label) =>
          label.name.trim().toLowerCase() === defaultLabel.name.toLowerCase(),
      ),
  );

  const orderedNodes = useMemo(
    () =>
      [...nodes].sort(
        (left, right) =>
          left.position.x - right.position.x ||
          left.position.y - right.position.y,
      ),
    [nodes],
  );

  const incomingLinks = useMemo(() => {
    if (!selectedNode) return [];
    return edges
      .filter((edge) => edge.target === selectedNode.id)
      .map((edge) => ({
        edge,
        source: nodes.find((node) => node.id === edge.source),
      }))
      .filter(
        (entry): entry is { edge: Edge; source: FlowNode } =>
          entry.source !== undefined,
      );
  }, [edges, nodes, selectedNode]);

  const outgoingLinks = useMemo(() => {
    if (!selectedNode) return [];
    return edges
      .filter((edge) => edge.source === selectedNode.id)
      .map((edge) => ({
        edge,
        target: nodes.find((node) => node.id === edge.target),
      }))
      .filter(
        (entry): entry is { edge: Edge; target: FlowNode } =>
          entry.target !== undefined,
      );
  }, [edges, nodes, selectedNode]);

  const connectionTargets = useMemo(() => {
    if (!selectedNode) return [];
    return orderedNodes.filter(
      (node) =>
        node.id !== selectedNode.id &&
        !edges.some(
          (edge) =>
            edge.source === selectedNode.id && edge.target === node.id,
        ),
    );
  }, [edges, orderedNodes, selectedNode]);

  function updateNodeData(id: string, patch: Partial<FlowNodeData>) {
    setNodes((current) =>
      current.map((node) =>
        node.id === id
          ? { ...node, data: { ...node.data, ...patch } }
          : node,
      ),
    );
  }

  function updateSelected(patch: Partial<FlowNodeData>) {
    if (!selectedNodeId) return;
    updateNodeData(selectedNodeId, patch);
  }

  function setAutoLabelValue(value: string) {
    if (!selectedNode) return;
    if (value === "__default__") {
      updateSelected({ autoLabelId: undefined, useLabelAsStep: false });
      return;
    }
    if (value === "__none__") {
      updateSelected({ autoLabelId: null, useLabelAsStep: false });
      return;
    }
    const label = boardLabels.find((entry) => entry.id === value);
    if (selectedNode.data.useLabelAsStep && label) {
      updateSelected({
        autoLabelId: label.id,
        label: label.name,
        color: label.color,
      });
      return;
    }
    updateSelected({ autoLabelId: value });
  }

  function setUseLabelAsStep(enabled: boolean) {
    if (!selectedNode || selectedNode.data.kind !== "status") return;
    if (!enabled) {
      updateSelected({ useLabelAsStep: false });
      return;
    }
    if (!selectedLabelRecord) return;
    updateSelected({
      label: selectedLabelRecord.name,
      color: selectedLabelRecord.color,
      useLabelAsStep: true,
    });
  }

  function submitNewLabel() {
    const trimmed = newLabelName.trim();
    if (!trimmed || !selectedNodeId) return;
    const nodeId = selectedNodeId;
    const linked = Boolean(
      nodes.find((node) => node.id === nodeId)?.data.useLabelAsStep,
    );
    startLabelTransition(async () => {
      const result = await createLabel({
        boardId,
        name: trimmed,
        color: newLabelColor,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const created: BoardLabel = {
        id: result.data.labelId,
        name: trimmed,
        color: newLabelColor,
      };
      setAddedLabels((current) => [...current, created]);
      labelsChangedRef.current = true;
      updateNodeData(nodeId, {
        autoLabelId: created.id,
        ...(linked ? { label: created.name, color: created.color } : {}),
      });
      setCreatingLabel(false);
      setNewLabelName("");
      setNewLabelColor(LABEL_COLORS[0].value);
      toast.success(`Label “${trimmed}” created and applied.`);
    });
  }

  function addDefaultLabels() {
    startLabelTransition(async () => {
      const result = await ensureDefaultBoardLabels(boardId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setAddedLabels(result.data.labels);
      labelsChangedRef.current = true;
      toast.success("Default labels added.");
    });
  }

  function handleOpenChange(next: boolean) {
    if (!next) setManagingStepTypes(false);
    onOpenChange(next);
    if (!next && labelsChangedRef.current) {
      labelsChangedRef.current = false;
      router.refresh();
    }
  }

  function setStepType(node: FlowNode, stepTypeId: string) {
    const definition =
      allStepTypes.find((entry) => entry.id === stepTypeId) ??
      resolveStepTypeDefinition({ stepTypeId }, stepTypes);
    setNodes((current) =>
      current.map((entry) =>
        entry.id === node.id
          ? {
              ...entry,
              data: {
                ...entry.data,
                stepTypeId: definition.id,
                role: compatibilityRoleForStepType(definition),
              },
            }
          : entry,
      ),
    );
  }

  function setStepTypeById(id: string, stepTypeId: string) {
    const node = nodes.find((entry) => entry.id === id);
    if (node) setStepType(node, stepTypeId);
  }

  function deleteNodeById(id: string) {
    const node = nodes.find((entry) => entry.id === id);
    if (!node || node.data.kind !== "status") return;
    setNodes((current) => current.filter((entry) => entry.id !== id));
    setEdges((current) =>
      current.filter((edge) => edge.source !== id && edge.target !== id),
    );
    if (selectedNodeId === id) setSelectedNodeId(null);
  }

  function focusNode(id: string, attempt = 0) {
    const instance = flowRef.current;
    const node = instance?.getNode(id);
    if ((!instance || !node) && attempt < 8) {
      window.setTimeout(() => focusNode(id, attempt + 1), 60);
      return;
    }
    if (!instance || !node) return;

    const box = canvasRef.current;
    const width = box?.clientWidth ?? 0;
    const height = box?.clientHeight ?? 0;
    const viewport = instance.getViewport();
    const nodeWidth = node.measured?.width ?? NODE_WIDTH;
    const nodeHeight = node.measured?.height ?? 68;
    const inspectorWidth = window.matchMedia("(min-width: 1024px)").matches
      ? 344
      : 0;
    const visibleWidth = Math.max(width - inspectorWidth, 240);
    const screenX = node.position.x * viewport.zoom + viewport.x;
    const screenY = node.position.y * viewport.zoom + viewport.y;
    const visible =
      screenX >= 12 &&
      screenY >= 12 &&
      screenX + nodeWidth * viewport.zoom <= visibleWidth - 12 &&
      screenY + nodeHeight * viewport.zoom <= height - 12;

    if (visible && width > 0) return;

    const zoom = Math.max(viewport.zoom, 0.8);
    const offset = inspectorWidth / 2 / zoom;
    instance.setCenter(
      node.position.x + nodeWidth / 2 + offset,
      node.position.y + nodeHeight / 2,
      { zoom, duration: 260 },
    );
  }

  function selectNode(id: string, focus = false) {
    setSelectedNodeId(id);
    if (focus) {
      window.setTimeout(() => focusNode(id), 30);
    }
  }

  function addStatus(stepType?: WorkflowStepType) {
    const definition =
      stepType ??
      BUILTIN_STEP_TYPES.find((entry) => entry.id === "standard")!;
    const maxX = nodes.reduce(
      (maximum, node) => Math.max(maximum, node.position.x),
      0,
    );
    const anchor = selectedNode;
    let position = anchor
      ? {
          x: anchor.position.x + COLUMN_GAP,
          y: anchor.position.y + ROW_GAP,
        }
      : { x: nodes.length > 0 ? maxX + COLUMN_GAP : 0, y: 0 };
    while (
      nodes.some(
        (node) =>
          Math.abs(node.position.x - position.x) < 1 &&
          Math.abs(node.position.y - position.y) < 1,
      )
    ) {
      position = { ...position, y: position.y + ROW_GAP };
    }

    const id = `status:${crypto.randomUUID()}`;
    const node: FlowNode = {
      id,
      type: "workflow",
      position,
      data: {
        label:
          definition.id === "standard" ? "New status" : definition.name,
        kind: "status",
        listId: null,
        color: definition.color,
        role: compatibilityRoleForStepType(definition),
        stepTypeId: definition.id,
      },
      deletable: true,
    };
    setNodes((current) => [...current, node]);
    selectNode(id, true);
  }

  function deleteSelected() {
    if (!selectedNode || selectedNode.data.kind !== "status") return;
    deleteNodeById(selectedNode.id);
  }

  function connect(source: string, target: string) {
    if (source === target) return;
    setEdges((current) => {
      if (
        current.some(
          (edge) => edge.source === source && edge.target === target,
        )
      ) {
        return current;
      }
      return addEdge(makeEdge(source, target), current);
    });
  }

  function removeConnection(edgeId: string) {
    setEdges((current) => current.filter((edge) => edge.id !== edgeId));
  }

  function autoArrange() {
    setNodes(arrangeNodes(nodes, edges));
    window.setTimeout(() => {
      flowRef.current?.fitView({
        padding: "8%",
        maxZoom: 1.1,
        duration: 260,
      });
    }, 80);
  }

  function resetFlow() {
    const next = defaultWorkflow(lists);
    setNodes(toFlowNodes(next));
    setEdges(toFlowEdges(next));
    setSelectedNodeId(null);
    window.setTimeout(() => {
      flowRef.current?.fitView({
        padding: "8%",
        maxZoom: 1.1,
        duration: 260,
      });
    }, 80);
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
      labelsChangedRef.current = false;
      router.refresh();
      onOpenChange(false);
    });
  }

  function deleteEdge(id: string) {
    setEdges((current) => current.filter((edge) => edge.id !== id));
    setEdgeMenu(null);
  }

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Delete" && event.key !== "Backspace") return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable=true]")) {
        return;
      }
      const selectedStatusIds = new Set(
        nodes
          .filter((node) => node.selected && node.data.kind === "status")
          .map((node) => node.id),
      );
      const selectedEdgeIds = new Set(
        edges.filter((edge) => edge.selected).map((edge) => edge.id),
      );
      if (selectedStatusIds.size === 0 && selectedEdgeIds.size === 0) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      setNodes((current) =>
        current.filter((node) => !selectedStatusIds.has(node.id)),
      );
      setEdges((current) =>
        current.filter(
          (edge) =>
            !selectedEdgeIds.has(edge.id) &&
            !selectedStatusIds.has(edge.source) &&
            !selectedStatusIds.has(edge.target),
        ),
      );
      if (selectedNodeId && selectedStatusIds.has(selectedNodeId)) {
        setSelectedNodeId(null);
      }
      if (selectedEdgeIds.size > 0) setEdgeMenu(null);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open, nodes, edges, selectedNodeId, setNodes, setEdges]);

  useEffect(() => {
    if (!edgeMenu) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setEdgeMenu(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [edgeMenu]);

  function onConnect(connection: Connection) {
    if (!connection.source || !connection.target) return;
    connect(connection.source, connection.target);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {managingStepTypes ? (
        <DialogContent className={STEP_TYPES_DIALOG_CLASS}>
          <StepTypesManager
            boardId={boardId}
            stepTypes={stepTypes}
            closeLabel="Back to flow"
            onClose={() => setManagingStepTypes(false)}
          />
        </DialogContent>
      ) : (
      <DialogContent className="flex h-[min(94dvh,860px)] w-[calc(100vw-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[1240px]">
        <DialogHeader className="shrink-0 border-b border-border/70 px-5 py-4 pr-12">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <DialogTitle className="flex items-center gap-2">
                <Workflow className="size-4 text-brand" />
                Board flow
              </DialogTitle>
              <DialogDescription className="mt-1 max-w-2xl">
                Build the hand-off path for this board. Drag steps to arrange
                them, connect a step to its next status, and mark steps as
                done, issue, or error.
              </DialogDescription>
            </div>
            <div className="hidden shrink-0 items-center gap-1.5 rounded-full border border-border/70 bg-muted/40 px-2.5 py-1 text-[11px] font-medium text-muted-foreground sm:flex">
              {nodes.length} steps · {edges.length} transitions
            </div>
          </div>
        </DialogHeader>

        <div className="relative min-h-0 flex-1 bg-background">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage:
                "radial-gradient(60% 55% at 50% 0%, color-mix(in srgb, var(--brand) 7%, transparent), transparent 70%)",
            }}
          />
          <div ref={canvasRef} className="absolute inset-0">
            <FlowActionsContext.Provider
              value={{
                select: setSelectedNodeId,
                setStepType: setStepTypeById,
                delete: deleteNodeById,
                labels: boardLabels,
                stepTypes,
              }}
            >
            <ReactFlow<FlowNode, Edge>
              className="workflow-canvas"
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              onNodesDelete={(deleted) => {
                if (deleted.some((node) => node.id === selectedNodeId)) {
                  setSelectedNodeId(null);
                }
              }}
              onInit={(instance) => {
                flowRef.current = instance;
              }}
              onNodeClick={(_, node) => selectNode(node.id, true)}
              onPaneClick={() => {
                setSelectedNodeId(null);
                setEdgeMenu(null);
              }}
              onEdgeContextMenu={(event, edge) => {
                event.preventDefault();
                event.stopPropagation();
                setEdgeMenu({
                  x: Math.min(event.clientX, window.innerWidth - 208),
                  y: Math.min(event.clientY, window.innerHeight - 120),
                  edgeId: edge.id,
                });
                setEdges((current) =>
                  current.map((entry) => ({
                    ...entry,
                    selected: entry.id === edge.id,
                  })),
                );
              }}
              isValidConnection={(connection) =>
                Boolean(
                  connection.source &&
                    connection.target &&
                    connection.source !== connection.target &&
                    !edges.some(
                      (edge) =>
                        edge.source === connection.source &&
                        edge.target === connection.target,
                    ),
                )
              }
              fitView
              fitViewOptions={{ padding: "8%", maxZoom: 1.1 }}
              minZoom={0.35}
              maxZoom={1.2}
              zoomOnDoubleClick={false}
              defaultEdgeOptions={{
                type: "smoothstep",
                markerEnd: {
                  type: MarkerType.ArrowClosed,
                  width: 16,
                  height: 16,
                  color: "var(--muted-foreground)",
                },
                style: { strokeWidth: 1.6 },
              }}
              connectionLineStyle={{
                stroke: "var(--muted-foreground)",
                strokeWidth: 1.6,
              }}
              proOptions={{ hideAttribution: true }}
            >
              <Background
                variant={BackgroundVariant.Dots}
                gap={22}
                size={1}
                color="var(--border)"
              />
            </ReactFlow>
            </FlowActionsContext.Provider>
          </div>

          {edgeMenu &&
            typeof document !== "undefined" &&
            createPortal(
              <>
                <div
                  className="fixed inset-0 z-[60]"
                  onPointerDown={() => setEdgeMenu(null)}
                  aria-hidden
                />
                <div
                  role="menu"
                  className="glass-overlay fixed z-[61] w-52 rounded-xl p-1"
                  style={{ left: edgeMenu.x, top: edgeMenu.y }}
                >
                  <p className="px-2 py-1.5 text-[10px] font-medium text-muted-foreground">
                    Transition
                  </p>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => deleteEdge(edgeMenu.edgeId)}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-destructive transition-colors hover:bg-destructive/10"
                  >
                    <Trash2 className="size-3.5" />
                    Delete transition
                    <span className="ml-auto text-[10px] text-muted-foreground">
                      Del
                    </span>
                  </button>
                </div>
              </>,
              document.body,
            )}

          <div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex flex-wrap items-start justify-between gap-2">
            <div className="pointer-events-auto flex items-center gap-0.5 rounded-xl border border-border/70 bg-card/85 p-1 shadow-sm backdrop-blur-md">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 gap-1.5 px-2 text-xs"
                  >
                    <Plus className="size-3.5" />
                    Add step
                    <ChevronDown className="size-3 opacity-60" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="start"
                  className="max-h-80 w-56 overflow-y-auto"
                >
                  <DropdownMenuLabel>Add a step</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {allStepTypes.map((type) => (
                    <DropdownMenuItem
                      key={type.id}
                      onSelect={() => addStatus(type)}
                    >
                      <span style={{ color: type.color }}>
                        <StepTypeIcon icon={type.icon} className="size-4" />
                      </span>
                      {type.id === "standard"
                        ? "Standard step"
                        : `${type.name} step`}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              <span className="h-4 w-px bg-border" />
              <Button
                size="sm"
                variant="ghost"
                className="h-7 gap-1.5 px-2 text-xs text-muted-foreground"
                onClick={autoArrange}
              >
                <WandSparkles className="size-3.5" />
                Auto arrange
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 gap-1.5 px-2 text-xs text-muted-foreground"
                onClick={resetFlow}
              >
                <RotateCcw className="size-3.5" />
                Reset
              </Button>
            </div>
          </div>

          <div className="absolute bottom-3 left-3 z-10 flex flex-col overflow-hidden rounded-xl border border-border/70 bg-card/90 shadow-sm">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Zoom in"
              onClick={() => flowRef.current?.zoomIn({ duration: 180 })}
            >
              <Plus className="size-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Zoom out"
              onClick={() => flowRef.current?.zoomOut({ duration: 180 })}
            >
              <Minus className="size-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Fit flow to view"
              onClick={() =>
                flowRef.current?.fitView({
                  padding: "8%",
                  maxZoom: 1.1,
                  duration: 240,
                })
              }
            >
              <Maximize2 className="size-3.5" />
            </Button>
          </div>

          {!selectedNode && (
            <div className="absolute right-3 bottom-3 z-10 hidden items-center gap-1.5 rounded-full border border-border/70 bg-card/80 px-3 py-1.5 text-[11px] text-muted-foreground backdrop-blur-md sm:flex">
              <Spline className="size-3.5" />
              Drag to connect · select + Delete to remove · right-click for actions
            </div>
          )}

          {selectedNode && (
            <aside className="glass-overlay animate-in fade-in-0 slide-in-from-right-2 absolute top-3 right-3 bottom-3 z-20 flex w-[320px] max-w-[calc(100%-1.5rem)] flex-col overflow-hidden rounded-2xl duration-200">
              <div className="flex items-start justify-between gap-2 border-b border-border/70 px-4 py-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-muted-foreground">
                    Step settings
                  </p>
                  <p className="mt-0.5 truncate text-sm font-semibold">
                    {selectedNode.data.label}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Close step settings"
                  onClick={() => setSelectedNodeId(null)}
                >
                  <X className="size-4" />
                </Button>
              </div>

              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
                <div className="space-y-2">
                  <Label htmlFor="workflow-node-label">Label</Label>
                  <Input
                    id="workflow-node-label"
                    value={selectedNode.data.label}
                    maxLength={80}
                    disabled={
                      selectedNode.data.kind === "list" ||
                      selectedUsesLabelAsStep
                    }
                    onChange={(event) =>
                      updateSelected({ label: event.target.value })
                    }
                  />
                  {selectedNode.data.kind === "list" ? (
                    <p className="text-[11px] text-muted-foreground">
                      This label comes from the board column. Rename the column
                      to change it.
                    </p>
                  ) : selectedUsesLabelAsStep && selectedLabelRecord ? (
                    <p className="text-[11px] text-muted-foreground">
                      Driven by the “{selectedLabelRecord.name}” label. Turn
                      off “Use label as step name &amp; color” to edit manually.
                    </p>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <Label>Color</Label>
                  <ColorPicker
                    value={selectedNode.data.color}
                    onChange={(color) => updateSelected({ color })}
                    presets={LABEL_COLORS}
                    disabled={selectedUsesLabelAsStep}
                  />
                  {selectedUsesLabelAsStep && selectedLabelRecord && (
                    <p className="text-[11px] text-muted-foreground">
                      Color follows the “{selectedLabelRecord.name}” label.
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label>Step type</Label>
                  <div className="grid grid-cols-2 gap-2">
                    {allStepTypes.map((type) => {
                      const selected = selectedStepType?.id === type.id;
                      return (
                        <button
                          key={type.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setStepType(selectedNode, type.id)}
                          className={cn(
                            "flex flex-col items-start gap-1 rounded-xl border px-3 py-2.5 text-left transition-colors",
                            selected
                              ? "border-foreground/30 bg-foreground/[0.06]"
                              : "border-border/70 bg-background/40 hover:bg-muted/40",
                          )}
                        >
                          <span className="flex w-full items-center gap-1.5 text-xs font-semibold">
                            <span style={{ color: type.color }}>
                              <StepTypeIcon
                                icon={type.icon}
                                className="size-3.5"
                              />
                            </span>
                            <span className="truncate">{type.name}</span>
                            {!type.builtIn && (
                              <span className="ml-auto shrink-0 rounded-full border border-border/70 px-1.5 py-0.5 text-[9px] font-medium text-muted-foreground">
                                Custom
                              </span>
                            )}
                          </span>
                          <span className="line-clamp-2 text-[10px] leading-relaxed text-muted-foreground">
                            {type.description}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full justify-center gap-1.5"
                    onClick={() => setManagingStepTypes(true)}
                  >
                    <Layers className="size-3.5" />
                    Manage step types
                  </Button>
                </div>

                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="workflow-node-auto-label">
                      Label when card moves here
                    </Label>
                    <Select
                      value={selectedAutoLabelValue}
                      onValueChange={setAutoLabelValue}
                    >
                      <SelectTrigger
                        id="workflow-node-auto-label"
                        size="sm"
                        className="w-full"
                        aria-label="Auto label for this step"
                      >
                        <SelectValue placeholder="Choose a label" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__default__">
                          <span className="inline-flex min-w-0 items-center gap-2">
                            <LabelColorDot
                              color={selectedDefaultLabel?.color}
                              hollow={!selectedDefaultLabel}
                            />
                            <span className="truncate">
                              Default
                              {selectedDefaultLabel
                                ? ` · ${selectedDefaultLabel.name}`
                                : " · no label"}
                            </span>
                          </span>
                        </SelectItem>
                        <SelectItem value="__none__">
                          <span className="inline-flex min-w-0 items-center gap-2">
                            <LabelColorDot hollow />
                            <span className="truncate">No label</span>
                          </span>
                        </SelectItem>
                        {boardLabels.map((label) => (
                          <SelectItem key={label.id} value={label.id}>
                            <span className="inline-flex min-w-0 items-center gap-2">
                              <LabelColorDot color={label.color} />
                              <span className="truncate">{label.name}</span>
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {selectedAutoLabel ? (
                      <div className="flex items-center gap-2">
                        <span className="inline-flex max-w-full items-center gap-1.5 truncate rounded-md border border-border/70 bg-background/60 px-2 py-0.5 text-[11px] font-medium">
                          <LabelColorDot color={selectedAutoLabel.color} />
                          <span className="truncate">
                            {selectedAutoLabel.name}
                          </span>
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {selectedAutoLabel.isDefault
                            ? "Default flow label"
                            : "Board label"}
                        </span>
                      </div>
                    ) : (
                      <p className="text-[11px] text-muted-foreground">
                        No label is added for this step.
                      </p>
                    )}
                    <p className="text-[11px] leading-relaxed text-muted-foreground">
                      {selectedStepType?.description}
                      {selectedStepType?.behaviors.completesCard
                        ? " Moving a card here ticks it complete and applies the label; moving it out reopens it."
                        : " Moving a card here applies the selected label."}
                      {selectedStepType?.behaviors.lockCards
                        ? " Cards in this step are locked from moving out."
                        : ""}
                    </p>
                    {selectedNode.data.kind === "status" ? (
                      <div className="flex items-start gap-2 rounded-lg border border-border/70 bg-background/40 p-2.5">
                        <Checkbox
                          id="workflow-node-use-label"
                          checked={selectedUsesLabelAsStep}
                          disabled={!selectedLabelRecord || labelPending}
                          onCheckedChange={(checked) =>
                            setUseLabelAsStep(checked === true)
                          }
                          aria-label="Use label as step name and color"
                          className="mt-0.5"
                        />
                        <div className="min-w-0 space-y-0.5">
                          <Label
                            htmlFor="workflow-node-use-label"
                            className="text-xs font-medium"
                          >
                            Use label as step name &amp; color
                          </Label>
                          <p className="text-[11px] leading-relaxed text-muted-foreground">
                            {selectedLabelRecord
                              ? "Step name, color, and diagram dot follow this label. Renaming or recoloring the label updates the step."
                              : "Choose a specific board label above to link the step name and color."}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <p className="text-[11px] text-muted-foreground">
                        List steps keep the board column name. Choose a card
                        label above.
                      </p>
                    )}
                    <div className="space-y-1.5 pt-1.5">
                      <Label htmlFor="workflow-node-auto-label-mode">
                        Existing labels
                      </Label>
                      <Select
                        value={selectedNode.data.autoLabelMode ?? "keep"}
                        onValueChange={(value) =>
                          updateSelected({
                            autoLabelMode:
                              value === "replace" ? "replace" : "keep",
                          })
                        }
                      >
                        <SelectTrigger
                          id="workflow-node-auto-label-mode"
                          size="sm"
                          className="w-full"
                          aria-label="Existing label behavior"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="keep">
                            Keep existing labels
                          </SelectItem>
                          <SelectItem value="replace">
                            Replace with new label
                          </SelectItem>
                        </SelectContent>
                      </Select>
                      <p className="text-[11px] leading-relaxed text-muted-foreground">
                        {selectedNode.data.autoLabelMode === "replace"
                          ? "Labels applied by other flow steps are removed before this step's label is added. Other labels stay."
                          : "Default: existing labels are kept and this step's label is added. Nothing is removed."}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 gap-1.5 px-2.5 text-[11px]"
                      disabled={labelPending}
                      onClick={() => setCreatingLabel((current) => !current)}
                    >
                      <Plus className="size-3.5" />
                      New label
                    </Button>
                    {missingDefaultLabels.length > 0 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 max-w-full gap-1.5 px-2.5 text-[11px]"
                        disabled={labelPending}
                        onClick={addDefaultLabels}
                      >
                        Add defaults
                        <span className="truncate text-muted-foreground">
                          {missingDefaultLabels
                            .map((label) => label.name)
                            .join(", ")}
                        </span>
                      </Button>
                    )}
                  </div>
                  {creatingLabel && (
                    <div className="space-y-2 rounded-lg border border-border/70 bg-background/50 p-2.5">
                      <Input
                        value={newLabelName}
                        onChange={(event) =>
                          setNewLabelName(event.target.value)
                        }
                        placeholder="Label name (Planning, Info…)"
                        aria-label="New label name"
                        maxLength={40}
                        disabled={labelPending}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            submitNewLabel();
                          }
                        }}
                      />
                      <ColorPicker
                        value={newLabelColor}
                        onChange={setNewLabelColor}
                        presets={LABEL_COLORS}
                        disabled={labelPending}
                      />
                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={labelPending}
                          onClick={() => {
                            setCreatingLabel(false);
                            setNewLabelName("");
                            setNewLabelColor(LABEL_COLORS[0].value);
                          }}
                        >
                          Cancel
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          disabled={labelPending || !newLabelName.trim()}
                          onClick={submitNewLabel}
                        >
                          {labelPending ? "Saving…" : "Create & apply"}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold">Incoming</p>
                    <span className="text-[10px] text-muted-foreground">
                      {incomingLinks.length}
                    </span>
                  </div>
                  {incomingLinks.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {incomingLinks.map(({ edge, source }) => (
                        <button
                          key={edge.id}
                          type="button"
                          onClick={() => selectNode(source.id, true)}
                          className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border/70 bg-background/60 px-2.5 py-1 text-[11px] text-muted-foreground transition-colors hover:text-foreground"
                        >
                          <span
                            className="size-1.5 shrink-0 rounded-full"
                            style={{ backgroundColor: source.data.color }}
                          />
                          <span className="truncate">
                            {source.data.label}
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      {selectedNode.data.kind === "list"
                        ? "This is a starting step."
                        : "No incoming steps yet. Connect a previous step to make this status reachable."}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold">Next steps</p>
                    <span className="text-[10px] text-muted-foreground">
                      {outgoingLinks.length}
                    </span>
                  </div>
                  {outgoingLinks.map(({ edge, target }) => (
                    <div
                      key={edge.id}
                      className="flex items-center gap-1 rounded-lg border border-border/70 bg-background/40 py-1 pr-1 pl-2.5"
                    >
                      <button
                        type="button"
                        onClick={() => selectNode(target.id, true)}
                        className="flex min-w-0 flex-1 items-center gap-1.5 py-0.5 text-left text-[11px] text-muted-foreground transition-colors hover:text-foreground"
                      >
                        <span
                          className="size-1.5 shrink-0 rounded-full"
                          style={{ backgroundColor: target.data.color }}
                        />
                        <span className="truncate">{target.data.label}</span>
                        <ArrowRight className="ml-auto size-3 shrink-0 opacity-50" />
                      </button>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`Remove connection to ${target.data.label}`}
                        onClick={() => removeConnection(edge.id)}
                      >
                        <X className="size-3" />
                      </Button>
                    </div>
                  ))}
                  {connectionTargets.length > 0 && (
                    <Select
                      value=""
                      onValueChange={(targetId) =>
                        connect(selectedNode.id, targetId)
                      }
                    >
                      <SelectTrigger
                        size="sm"
                        className="w-full"
                        aria-label="Connect to a step"
                      >
                        <SelectValue placeholder="Connect to a step…" />
                      </SelectTrigger>
                      <SelectContent>
                        {connectionTargets.map((node) => (
                          <SelectItem key={node.id} value={node.id}>
                            {node.data.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  {connectionTargets.length === 0 && (
                    <p className="text-xs text-muted-foreground">
                      {nodes.length <= 1
                        ? "Add another step to create a transition."
                        : "This step is connected to every other step."}
                    </p>
                  )}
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
            </aside>
          )}
        </div>

        <div className="shrink-0 border-t border-border/70 bg-muted/20 px-4 py-2.5">
          <div className="flex items-center gap-2 overflow-x-auto scrollbar-none">
            <span className="shrink-0 text-[11px] font-medium text-muted-foreground">
              Steps
            </span>
            <span className="h-4 w-px shrink-0 bg-border" />
            <div className="flex items-center gap-1.5">
              {orderedNodes.map((node) => {
                const selected = node.id === selectedNodeId;
                const nodeStepType = resolveStepTypeDefinition(
                  node.data,
                  stepTypes,
                );
                return (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => selectNode(node.id, true)}
                    aria-pressed={selected}
                    className={cn(
                      "inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-medium transition-colors",
                      selected
                        ? "border-foreground/30 bg-foreground/[0.06] text-foreground"
                        : "border-border/70 bg-card/70 text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    <LabelColorDot
                      color={node.data.color}
                      className="size-1.5"
                    />
                    <span className="max-w-[140px] truncate">
                      {node.data.label}
                    </span>
                    {nodeStepType.id !== "standard" && (
                      <span style={{ color: nodeStepType.color }}>
                        <StepTypeIcon
                          icon={nodeStepType.icon}
                          className="size-3"
                        />
                      </span>
                    )}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => addStatus()}
                className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full border border-dashed border-border px-2.5 text-[11px] font-medium text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground"
              >
                <Plus className="size-3" />
                Add step
              </button>
            </div>
          </div>
        </div>

        <DialogFooter className="m-0 shrink-0 border-t border-border/70 px-5 py-3">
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
      )}
    </Dialog>
  );
}
