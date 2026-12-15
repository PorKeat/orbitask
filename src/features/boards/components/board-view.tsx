"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import type { Role } from "@prisma/client";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragMoveEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { generateKeyBetween } from "fractional-indexing";
import {
  AlignLeft,
  ArrowRightLeft,
  CalendarDays,
  CheckCircle2,
  Eye,
  Flag,
  Hash,
  Loader2,
  MessageSquare,
  MoreHorizontal,
  Paperclip,
  Plus,
  SquareCheckBig,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AvatarGroup } from "@/components/ui/avatar";
import { UserAvatar } from "@/components/user-avatar";
import { BoardHeader } from "@/features/boards/components/board-header";
import { SortableList } from "@/features/boards/components/board-list";
import { useBoardRealtime } from "@/features/realtime/use-board-realtime";
import {
  applyFilters,
  emptyFilters,
  type BoardCard,
  type BoardCommentEvent,
  type BoardFilters,
  type BoardList,
  type BoardViewMode,
  type PresenceUser,
} from "@/features/boards/types";
import {
  bulkDeleteCards,
  bulkUpdateCards,
  moveCard,
} from "@/features/cards/actions";
import { recordBoardViewAction } from "@/features/boards/actions";
import { createList, moveList } from "@/features/lists/actions";
import type { BoardData } from "@/lib/queries";
import { coverStyle } from "@/lib/covers";
import {
  hasBoardAccess,
  type BoardAccessLevel,
} from "@/lib/board-roles";
import { formatDueDate, isOverdue } from "@/lib/format";
import { sortCardsForList } from "@/lib/list-sort";
import { enqueueOfflineMutation } from "@/lib/offline-queue";
import { priorityMeta } from "@/lib/priorities";
import { cn } from "@/lib/utils";
import { normalizeWorkflow } from "@/lib/workflow";

const viewLoading = (
  <div className="grid min-h-0 flex-1 place-items-center py-16">
    <Loader2 className="size-5 animate-spin text-muted-foreground" />
  </div>
);

const loadCardDialog = () =>
  import("@/features/cards/components/card-dialog").then(
    (module) => module.CardDialog,
  );
const loadBacklogView = () =>
  import("@/features/boards/components/views/backlog-view").then(
    (module) => module.BacklogView,
  );
const loadCalendarView = () =>
  import("@/features/boards/components/views/calendar-view").then(
    (module) => module.CalendarView,
  );
const loadDashboardView = () =>
  import("@/features/boards/components/views/dashboard-view").then(
    (module) => module.DashboardView,
  );
const loadMapView = () =>
  import("@/features/boards/components/views/map-view").then(
    (module) => module.MapView,
  );
const loadTableView = () =>
  import("@/features/boards/components/views/table-view").then(
    (module) => module.TableView,
  );
const loadTimelineView = () =>
  import("@/features/boards/components/views/timeline-view").then(
    (module) => module.TimelineView,
  );

const CardDialog = dynamic(loadCardDialog, {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 z-50 grid place-items-center bg-background/50 backdrop-blur-sm">
      <Loader2 className="size-5 animate-spin text-muted-foreground" />
    </div>
  ),
});
const BacklogView = dynamic(loadBacklogView, { loading: () => viewLoading });
const CalendarView = dynamic(loadCalendarView, { loading: () => viewLoading });
const DashboardView = dynamic(loadDashboardView, {
  loading: () => viewLoading,
});
const MapView = dynamic(loadMapView, { loading: () => viewLoading });
const TableView = dynamic(loadTableView, { loading: () => viewLoading });
const TimelineView = dynamic(loadTimelineView, {
  loading: () => viewLoading,
});

type WorkspaceBoard = {
  id: string;
  name: string;
  coverType: "GRADIENT" | "IMAGE";
  coverPreset: string;
  coverImagePath: string | null;
};

type ArchivedList = {
  id: string;
  title: string;
  color: string | null;
  archivedAt: Date | string | null;
  _count: { cards: number };
};

type ArchivedCard = {
  id: string;
  title: string;
  archivedAt: Date | string | null;
  list: { title: string; archivedAt: Date | string | null };
};

type BoardActivity = {
  id: string;
  summary: string;
  createdAt: string | Date;
  actor: { id: string; name: string | null; image: string | null } | null;
};

export function BoardView({
  board,
  currentUser,
  role,
  accessLevel,
  isBoardGuest = false,
  initialCardId,
  workspaceBoards,
  view,
  showCompletedByDefault = true,
  archivedLists,
  archivedCards,
  activity = [],
}: {
  board: BoardData;
  currentUser: PresenceUser;
  role: Role;
  accessLevel: BoardAccessLevel;
  isBoardGuest?: boolean;
  initialCardId: string | null;
  workspaceBoards: WorkspaceBoard[];
  view: BoardViewMode;
  showCompletedByDefault?: boolean;
  archivedLists: ArchivedList[];
  archivedCards: ArchivedCard[];
  activity?: BoardActivity[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const canEdit = hasBoardAccess(accessLevel, "EDIT");
  const canComment = hasBoardAccess(accessLevel, "COMMENT");
  const canManageBoard = accessLevel === "MANAGE";
  const [lists, setLists] = useState<BoardList[]>(board.lists);
  const [filters, setFilters] = useState<BoardFilters>(() =>
    emptyFilters({ showCompleted: showCompletedByDefault }),
  );
  const [selectedCardId, setSelectedCardId] = useState<string | null>(
    initialCardId,
  );
  const [selectedCardSnapshot, setSelectedCardSnapshot] =
    useState<BoardCard | null>(null);
  const [activeList, setActiveList] = useState<BoardList | null>(null);
  const [activeCard, setActiveCard] = useState<BoardCard | null>(null);
  const [dragPreview, setDragPreview] = useState<{
    cardId: string;
    sourceListId: string;
    targetListId: string;
    index: number;
  } | null>(null);
  const [addingList, setAddingList] = useState(false);
  const [listTitle, setListTitle] = useState("");
  const [creatingList, setCreatingList] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkPending, startBulkTransition] = useTransition();

  const { presence } = useBoardRealtime({
    boardId: board.id,
    currentUserId: currentUser.id,
    onBoardEvent: () => router.refresh(),
  });

  useEffect(() => {
    setLists(board.lists);
  }, [board]);

  useEffect(() => {
    void recordBoardViewAction(board.id);
  }, [board.id]);

  useEffect(() => {
    // Warm the card dialog and view chunks after first paint so opening a card
    // or switching views is instant without putting every view on the initial
    // board payload.
    const preload = () => {
      void loadCardDialog();
      void loadBacklogView();
      void loadCalendarView();
      void loadDashboardView();
      void loadMapView();
      void loadTableView();
      void loadTimelineView();
    };
    if (typeof window.requestIdleCallback === "function") {
      const idle = window.requestIdleCallback(preload, { timeout: 2500 });
      return () => window.cancelIdleCallback(idle);
    }
    const timer = window.setTimeout(preload, 1200);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    function onComment(event: Event) {
      const detail = (event as CustomEvent<BoardCommentEvent>).detail;
      if (!detail?.cardId || !detail.delta) return;
      setLists((current) =>
        current.map((list) => ({
          ...list,
          cards: list.cards.map((card) =>
            card.id === detail.cardId
              ? {
                  ...card,
                  _count: {
                    comments: Math.max(
                      0,
                      card._count.comments + detail.delta,
                    ),
                  },
                }
              : card,
          ),
        })),
      );
    }
    window.addEventListener("orbitask:board-comment", onComment);
    return () =>
      window.removeEventListener("orbitask:board-comment", onComment);
  }, []);

  useEffect(() => {
    if (initialCardId) setSelectedCardId(initialCardId);
  }, [initialCardId]);

  const allCards = useMemo(
    () => lists.flatMap((list) => list.cards),
    [lists],
  );
  const workflow = useMemo(
    () => normalizeWorkflow(board.workflow, board.lists, board.stepTypes),
    [board.workflow, board.lists, board.stepTypes],
  );
  const headerWorkspaceBoards = useMemo(
    () =>
      workspaceBoards.map((item) => ({
        id: item.id,
        name: item.name,
      })),
    [workspaceBoards],
  );

  const selectedCard = selectedCardId
    ? allCards.find((card) => card.id === selectedCardId) ?? null
    : null;
  const displayedCard = selectedCard ?? selectedCardSnapshot;

  // Keep the dialog open across workflow transitions. The board data can be
  // briefly empty while a server refresh completes; the snapshot bridges that
  // gap and is replaced as soon as the updated card arrives.
  useEffect(() => {
    if (selectedCard) setSelectedCardSnapshot(selectedCard);
  }, [selectedCard]);

  const filtered = useMemo(
    () =>
      new Map(
        lists.map((list) => [
          list.id,
          sortCardsForList(applyFilters(list.cards, filters), list.sortMode),
        ]),
      ),
    [lists, filters],
  );

  const activeListCards = activeList
    ? (filtered.get(activeList.id) ?? activeList.cards)
    : [];

  const renderedCards = useMemo(() => {
    const map = new Map<string, BoardCard[]>();
    const draggedCard = dragPreview
      ? allCards.find((card) => card.id === dragPreview.cardId)
      : null;

    for (const list of lists) {
      const base = filtered.get(list.id) ?? list.cards;
      if (!dragPreview) {
        map.set(list.id, base);
        continue;
      }

      const withoutDragged = base.filter(
        (card) => card.id !== dragPreview.cardId,
      );
      if (list.id === dragPreview.targetListId && draggedCard) {
        const inserted = [...withoutDragged];
        const insertAt = Math.max(
          0,
          Math.min(dragPreview.index, inserted.length),
        );
        inserted.splice(insertAt, 0, draggedCard);
        map.set(list.id, inserted);
      } else {
        map.set(list.id, withoutDragged);
      }
    }

    return map;
  }, [allCards, dragPreview, filtered, lists]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  function onDragStart(event: DragStartEvent) {
    document.body.style.cursor = "grabbing";
    const data = event.active.data.current;
    if (data?.type === "card") {
      const card =
        allCards.find((item) => item.id === event.active.id) ?? null;
      setActiveCard(card);
      setActiveList(null);
      if (card) {
        const visible =
          filtered.get(card.listId) ??
          lists.find((list) => list.id === card.listId)?.cards ??
          [];
        const index = Math.max(
          0,
          visible.findIndex((item) => item.id === card.id),
        );
        setDragPreview({
          cardId: card.id,
          sourceListId: card.listId,
          targetListId: card.listId,
          index,
        });
      }
    } else if (data?.type === "list") {
      setActiveList(
        lists.find((list) => list.id === event.active.id) ?? null,
      );
      setActiveCard(null);
      setDragPreview(null);
    }
  }

  function finishDrag() {
    document.body.style.cursor = "";
    setActiveCard(null);
    setActiveList(null);
    setDragPreview(null);
  }

  function updateCardPreview(event: DragMoveEvent) {
    const { active, over } = event;
    if (!over) return;
    const activeData = active.data.current;
    if (activeData?.type !== "card") return;

    const activeId = String(active.id);
    if (String(over.id) === activeId) return;

    const overData = over.data.current;
    let targetListId: string | null = null;
    let overCardId: string | null = null;
    if (overData?.type === "card") {
      targetListId = overData.listId;
      overCardId = String(over.id);
    } else if (overData?.type === "list-end" || overData?.type === "list") {
      targetListId = overData.listId;
    }
    if (!targetListId) return;

    const targetBase = (
      filtered.get(targetListId) ??
      lists.find((list) => list.id === targetListId)?.cards ??
      []
    ).filter((card) => card.id !== activeId);

    let insertIndex = targetBase.length;
    if (overCardId) {
      const overIndex = targetBase.findIndex((card) => card.id === overCardId);
      if (overIndex >= 0) {
        const overMiddle = over.rect.top + over.rect.height / 2;
        const activator = event.activatorEvent;
        const pointerY =
          activator && "clientY" in activator
            ? (activator as PointerEvent).clientY + event.delta.y
            : (() => {
                const activeRect =
                  active.rect.current.translated ??
                  active.rect.current.initial;
                return activeRect
                  ? activeRect.top + activeRect.height / 2
                  : overMiddle;
              })();
        insertIndex = overIndex + (pointerY > overMiddle ? 1 : 0);
      }
    }

    setDragPreview((current) => {
      if (
        current &&
        current.cardId === activeId &&
        current.targetListId === targetListId &&
        current.index === insertIndex
      ) {
        return current;
      }
      return {
        cardId: activeId,
        sourceListId: activeData.listId as string,
        targetListId,
        index: insertIndex,
      };
    });
  }

  const moveListTo = useCallback(
    (oldIndex: number, newIndex: number) => {
      if (
        oldIndex === newIndex ||
        oldIndex < 0 ||
        newIndex < 0 ||
        oldIndex >= lists.length ||
        newIndex >= lists.length
      ) {
        return;
      }

      const movedList = lists[oldIndex];
      const reordered = arrayMove(lists, oldIndex, newIndex);
      const previous = reordered[newIndex - 1]?.position ?? null;
      const next = reordered[newIndex + 1]?.position ?? null;
      const position = generateKeyBetween(previous, next);
      const updated = reordered.map((list) =>
        list.id === movedList.id ? { ...list, position } : list,
      );
      setLists(updated);
      if (!navigator.onLine) {
        void enqueueOfflineMutation(currentUser.id, {
          type: "move-list",
          payload: { listId: movedList.id, position },
        });
        toast.success("List move queued for sync.");
        return;
      }
      void moveList({ listId: movedList.id, position }).then((result) => {
        if (!result.ok) toast.error(result.error);
        router.refresh();
      });
    },
    [currentUser.id, lists, router],
  );

  function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    const preview = dragPreview;
    finishDrag();
    if (!over) return;

    const activeData = active.data.current;
    const overData = over.data.current;

    if (activeData?.type === "card") {
      if (!preview) return;
      const sourceList = lists.find(
        (list) => list.id === preview.sourceListId,
      );
      const targetList = lists.find(
        (list) => list.id === preview.targetListId,
      );
      if (!sourceList || !targetList) return;

      const card = sourceList.cards.find((item) => item.id === active.id);
      if (!card) return;

      if (
        sourceList.id !== targetList.id &&
        targetList.wipLimit &&
        targetList.wipLimit > 0 &&
        targetList.cards.length >= targetList.wipLimit
      ) {
        toast.error(
          `${targetList.title} is at its WIP limit (${targetList.wipLimit}). Move a card out first.`,
        );
        return;
      }

      const targetCards = targetList.cards.filter(
        (item) => item.id !== card.id,
      );
      const insertAt = Math.max(
        0,
        Math.min(preview.index, targetCards.length),
      );
      const previous = targetCards[insertAt - 1]?.position ?? null;
      const next = targetCards[insertAt]?.position ?? null;
      const position = generateKeyBetween(previous, next);
      const movedCard = { ...card, listId: targetList.id, position };
      const updatedTargetCards = [...targetCards];
      updatedTargetCards.splice(insertAt, 0, movedCard);

      if (sourceList.id === targetList.id) {
        const originalIds = sourceList.cards.map((item) => item.id);
        if (
          updatedTargetCards.length === originalIds.length &&
          updatedTargetCards.every((item, index) => item.id === originalIds[index])
        ) {
          return;
        }
        setLists((current) =>
          current.map((list) =>
            list.id === targetList.id
              ? { ...list, cards: updatedTargetCards }
              : list,
          ),
        );
      } else {
        setLists((current) =>
          current.map((list) => {
            if (list.id === sourceList.id) {
              return {
                ...list,
                cards: list.cards.filter((item) => item.id !== card.id),
              };
            }
            if (list.id === targetList.id) {
              return { ...list, cards: updatedTargetCards };
            }
            return list;
          }),
        );
      }

      if (!navigator.onLine) {
        void enqueueOfflineMutation(currentUser.id, {
          type: "move-card",
          payload: { cardId: card.id, listId: targetList.id, position },
        });
        toast.success("Card move queued for sync.");
        return;
      }

      void moveCard({
        cardId: card.id,
        listId: targetList.id,
        position,
      }).then((result) => {
        if (!result.ok) toast.error(result.error);
        router.refresh();
      });
      return;
    }

    if (activeData?.type === "list") {
      const targetListId =
        overData?.type === "list"
          ? over.id
          : overData?.type === "card" || overData?.type === "list-end"
            ? overData.listId
            : null;
      if (!targetListId) return;
      const oldIndex = lists.findIndex((list) => list.id === active.id);
      const newIndex = lists.findIndex((list) => list.id === targetListId);
      if (oldIndex < 0 || newIndex < 0 || oldIndex === newIndex) return;

      moveListTo(oldIndex, newIndex);
    }
  }

  const patchCard = useCallback(
    (cardId: string, updater: (card: BoardCard) => BoardCard) => {
      setLists((current) =>
        current.map((list) => {
          if (!list.cards.some((card) => card.id === cardId)) return list;
          return {
            ...list,
            cards: list.cards.map((card) =>
              card.id === cardId ? updater(card) : card,
            ),
          };
        }),
      );
    },
    [],
  );

  const toggleSelecting = useCallback(() => {
    setSelecting((current) => {
      if (current) setSelectedIds(new Set());
      return !current;
    });
  }, []);

  const toggleSelected = useCallback((cardId: string) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(cardId)) next.delete(cardId);
      else next.add(cardId);
      return next;
    });
  }, []);

  function clearSelection() {
    setSelectedIds(new Set());
    setSelecting(false);
  }

  function runBulkUpdate(input: {
    listId?: string;
    priority?: "NONE" | "LOW" | "MEDIUM" | "HIGH" | "URGENT";
    addLabelId?: string;
  }) {
    if (selectedIds.size === 0) return;
    startBulkTransition(async () => {
      const result = await bulkUpdateCards({
        cardIds: [...selectedIds],
        ...input,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(
        `${selectedIds.size} ${selectedIds.size === 1 ? "card" : "cards"} updated.`,
      );
      clearSelection();
      router.refresh();
    });
  }

  function runBulkDelete() {
    if (selectedIds.size === 0) return;
    startBulkTransition(async () => {
      const result = await bulkDeleteCards([...selectedIds]);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(
        `${selectedIds.size} ${selectedIds.size === 1 ? "card" : "cards"} deleted.`,
      );
      setBulkDeleteOpen(false);
      clearSelection();
      router.refresh();
    });
  }

  function addList() {
    if (!listTitle.trim()) {
      setAddingList(false);
      return;
    }
    setCreatingList(true);
    void createList({ boardId: board.id, title: listTitle }).then((result) => {
      setCreatingList(false);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setListTitle("");
      setAddingList(false);
      router.refresh();
    });
  }

  return (
    <div className="relative isolate flex h-full min-h-0 flex-col overflow-hidden bg-transparent">
      {board.useCoverBackground && (
        <div
          aria-hidden
          data-testid="board-cover-background"
          className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
        >
          <div
            className="absolute inset-0"
            style={
              board.coverType === "IMAGE" && board.coverImagePath
                ? {
                    backgroundImage: `url(/api/board-cover/${board.id})`,
                    backgroundSize: "cover",
                    backgroundPosition: "center",
                  }
                : { backgroundImage: coverStyle(board.coverPreset) }
            }
          />
          <div className="absolute inset-0 bg-background/55 dark:bg-background/65" />
          <div className="absolute inset-0 bg-gradient-to-b from-background/5 via-transparent to-background/20" />
        </div>
      )}
      <div className="liquid-chrome shrink-0 border-b">
        <BoardHeader
          board={board}
          workflow={workflow}
          role={role}
          view={view}
          canEdit={canEdit}
          canManage={canManageBoard}
          canInvite={
            !isBoardGuest &&
            (role !== "MEMBER" || board.workspace.membersCanInvite)
          }
          isGuest={isBoardGuest}
          currentUser={currentUser}
          presence={presence}
          cards={allCards}
          workspaceBoards={headerWorkspaceBoards}
          filters={filters}
          onFiltersChange={setFilters}
          onOpenCard={setSelectedCardId}
          selecting={selecting}
          onToggleSelecting={toggleSelecting}
          showSelection={view === "board" && canEdit}
          archivedLists={archivedLists}
          archivedCards={archivedCards}
        />
      </div>

      {accessLevel === "VIEW" && (
        <div className="flex shrink-0 items-center justify-center gap-2 border-b border-border/60 bg-muted/30 px-4 py-2 text-center text-xs text-muted-foreground">
          <Eye className="size-3.5 shrink-0" aria-hidden />
          View only — you can browse this board but not make changes.
        </div>
      )}
      {accessLevel === "COMMENT" && (
        <div className="flex shrink-0 items-center justify-center gap-2 border-b border-border/60 bg-muted/30 px-4 py-2 text-center text-xs text-muted-foreground">
          <Eye className="size-3.5 shrink-0" aria-hidden />
          You can comment on cards, but not edit this board.
        </div>
      )}

      {view === "backlog" && (
        <BacklogView
          boardId={board.id}
          lists={lists}
          sprints={board.sprints}
          canEdit={canEdit}
          canManage={canManageBoard}
          onOpenCard={setSelectedCardId}
        />
      )}

      {view === "table" && (
        <TableView
          lists={lists}
          sprints={board.sprints}
          canEdit={canEdit}
          onOpenCard={setSelectedCardId}
        />
      )}

      {view === "calendar" && (
        <CalendarView lists={lists} onOpenCard={setSelectedCardId} />
      )}

      {view === "timeline" && (
        <TimelineView
          lists={lists}
          milestones={board.milestones}
          onOpenCard={setSelectedCardId}
        />
      )}

      {view === "dashboard" && (
        <DashboardView
          boardId={board.id}
          lists={lists}
          sprints={board.sprints}
          milestones={board.milestones}
          activity={activity}
          methodology={board.methodology}
          canManage={canManageBoard}
          onOpenCard={setSelectedCardId}
        />
      )}

      {view === "map" && (
        <MapView lists={lists} onOpenCard={setSelectedCardId} />
      )}

      {view === "board" && (
        <>
      <DndContext
        id="board-dnd"
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={onDragStart}
        onDragOver={updateCardPreview}
        onDragMove={updateCardPreview}
        onDragEnd={onDragEnd}
        onDragCancel={finishDrag}
      >
        <div className="relative flex min-h-0 flex-1 items-start gap-3 overflow-x-auto overflow-y-hidden bg-transparent px-3 py-3 sm:px-4">
          <SortableContext
            items={lists.map((list) => list.id)}
            strategy={horizontalListSortingStrategy}
          >
            {lists.map((list, index) => (
              <SortableList
                key={list.id}
                list={list}
                cards={renderedCards.get(list.id) ?? list.cards}
                index={index}
                total={lists.length}
                boardId={board.id}
                userId={currentUser.id}
                workflow={workflow}
                canEdit={canEdit}
                onMove={moveListTo}
                onOpenCard={setSelectedCardId}
                selecting={selecting}
                selectedIds={selectedIds}
                onToggleSelect={toggleSelected}
              />
            ))}
          </SortableContext>

          {canEdit && (
            <div className="w-[270px] shrink-0">
              {addingList ? (
              <div className="kanban-list rounded-xl p-2">
                <input
                  value={listTitle}
                  onChange={(event) => setListTitle(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") addList();
                    if (event.key === "Escape") {
                      setAddingList(false);
                      setListTitle("");
                    }
                  }}
                  placeholder="Enter list title…"
                  autoFocus
                  maxLength={80}
                  className="h-8 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-foreground/40"
                />
                <div className="mt-2 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={addList}
                    disabled={creatingList}
                    className="inline-flex h-7 items-center gap-1 rounded-md bg-primary px-2.5 text-xs font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
                  >
                    {creatingList && <Loader2 className="size-3 animate-spin" />}
                    Add list
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAddingList(false);
                      setListTitle("");
                    }}
                    className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                    aria-label="Cancel adding list"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAddingList(true)}
                className={cn(
                  "flex h-10 w-full items-center gap-2 rounded-xl border border-dashed border-border bg-card/60 px-3 text-left text-sm font-medium text-muted-foreground transition-colors hover:border-foreground/25 hover:bg-card hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                )}
              >
                <Plus className="size-4" />
                Add another list
              </button>
            )}
          </div>
          )}
        </div>

        <DragOverlay
          dropAnimation={{
            duration: 280,
            easing: "cubic-bezier(0.18, 0.67, 0.6, 1.18)",
          }}
        >
          {activeCard ? (
            <div className="drag-overlay-card w-[286px] will-change-transform">
              <CardDragPreview
                card={activeCard}
                className="shadow-[var(--glass-overlay-shadow)]"
              />
            </div>
          ) : activeList ? (
            <div className="drag-overlay-list w-[286px] will-change-transform">
              <ListDragPreview
                list={activeList}
                cards={activeListCards}
              />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {selecting && (
        <div className="pointer-events-none absolute inset-x-3 bottom-3 z-30 flex justify-center">
          <div className="glass-overlay pointer-events-auto flex max-w-full flex-wrap items-center gap-1.5 rounded-xl px-2 py-1.5">
            <span className="px-1.5 text-xs font-medium tabular-nums">
              {selectedIds.size} selected
            </span>
            <span className="hidden h-4 w-px bg-border sm:block" />
            <Select
              value=""
              onValueChange={(value) => runBulkUpdate({ listId: value })}
              disabled={bulkPending || selectedIds.size === 0}
            >
              <SelectTrigger
                size="sm"
                className="h-7 w-auto gap-1 border-0 bg-transparent px-2 text-xs shadow-none"
                aria-label="Move selected cards to a list"
              >
                <ArrowRightLeft className="size-3.5" />
                <SelectValue placeholder="Move to" />
              </SelectTrigger>
              <SelectContent>
                {lists.map((list) => (
                  <SelectItem key={list.id} value={list.id}>
                    {list.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value=""
              onValueChange={(value) =>
                runBulkUpdate({
                  priority: value as "NONE" | "LOW" | "MEDIUM" | "HIGH" | "URGENT",
                })
              }
              disabled={bulkPending || selectedIds.size === 0}
            >
              <SelectTrigger
                size="sm"
                className="h-7 w-auto gap-1 border-0 bg-transparent px-2 text-xs shadow-none"
                aria-label="Set priority for selected cards"
              >
                <Flag className="size-3.5" />
                <SelectValue placeholder="Priority" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE">No priority</SelectItem>
                <SelectItem value="LOW">Low</SelectItem>
                <SelectItem value="MEDIUM">Medium</SelectItem>
                <SelectItem value="HIGH">High</SelectItem>
                <SelectItem value="URGENT">Urgent</SelectItem>
              </SelectContent>
            </Select>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 gap-1 px-2 text-xs"
                  disabled={bulkPending || selectedIds.size === 0}
                >
                  <Tag className="size-3.5" />
                  Label
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuLabel>Add label</DropdownMenuLabel>
                {board.labels.length === 0 ? (
                  <DropdownMenuItem disabled>No labels yet</DropdownMenuItem>
                ) : (
                  board.labels.map((label) => (
                    <DropdownMenuItem
                      key={label.id}
                      onSelect={() =>
                        runBulkUpdate({ addLabelId: label.id })
                      }
                    >
                      <span
                        className="size-2 rounded-full"
                        style={{ backgroundColor: label.color }}
                      />
                      <span className="truncate">{label.name}</span>
                    </DropdownMenuItem>
                  ))
                )}
              </DropdownMenuContent>
            </DropdownMenu>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 gap-1 px-2 text-xs text-destructive hover:text-destructive"
              onClick={() => setBulkDeleteOpen(true)}
              disabled={bulkPending || selectedIds.size === 0}
            >
              <Trash2 className="size-3.5" />
              Delete
            </Button>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="Clear selection"
              onClick={clearSelection}
            >
              <X className="size-3.5" />
            </Button>
          </div>
        </div>
      )}

      <AlertDialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete {selectedIds.size}{" "}
              {selectedIds.size === 1 ? "card" : "cards"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This removes the selected cards, their checklists, comments, and
              attachments. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={bulkPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={bulkPending}
              onClick={(event) => {
                event.preventDefault();
                runBulkDelete();
              }}
            >
              {bulkPending && <Loader2 className="size-4 animate-spin" />}
              Delete cards
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
        </>
      )}

      {selectedCardId && displayedCard && (
        <CardDialog
          key={displayedCard.id}
          open
          onOpenChange={(open) => {
            if (!open) {
              setSelectedCardId(null);
              setSelectedCardSnapshot(null);
              if (searchParams.has("card")) {
                const next = new URLSearchParams(searchParams.toString());
                next.delete("card");
                const query = next.toString();
                router.replace(
                  `/b/${board.id}${query ? `?${query}` : ""}`,
                  { scroll: false },
                );
              }
            }
          }}
          card={displayedCard}
          listName={
            lists.find((list) => list.id === displayedCard.listId)?.title ??
            "List"
          }
          boardId={board.id}
          lists={lists.map((list) => ({ id: list.id, title: list.title }))}
          labels={board.labels}
          customFields={board.customFields}
          members={board.workspace.members}
          currentUser={currentUser}
          allCards={allCards}
          sprints={board.sprints}
          milestones={board.milestones}
          methodology={board.methodology}
          definitionOfDone={board.definitionOfDone}
          workflow={workflow}
          canEdit={canEdit}
          canComment={canComment}
          onPatchCard={patchCard}
        />
      )}
    </div>
  );
}


function CardDragPreview({
  card,
  className,
}: {
  card: BoardCard;
  className?: string;
}) {
  const checklistTotal = card.checklists.reduce(
    (total, checklist) => total + checklist.items.length,
    0,
  );
  const checklistDone = card.checklists.reduce(
    (total, checklist) =>
      total + checklist.items.filter((item) => item.done).length,
    0,
  );
  const due = card.dueAt ? new Date(card.dueAt) : null;
  const overdue = due ? isOverdue(due) && !card.completed : false;
  const hasMeta =
    Boolean(due) ||
    Boolean(card.description) ||
    card.priority !== "NONE" ||
    card.storyPoints !== null ||
    checklistTotal > 0 ||
    card.attachments.length > 0 ||
    card._count.comments > 0 ||
    card.members.length > 0;

  return (
    <div
      className={cn(
        "kanban-card overflow-hidden rounded-xl",
        className,
      )}
    >
      <div className="p-3.5">
        {card.labels.length > 0 && (
          <div className="mb-2 flex flex-wrap items-center gap-1">
            {card.labels.slice(0, 5).map(({ label }) => (
              <span
                key={label.id}
                title={label.name}
                className="h-1.5 w-8 rounded-full"
                style={{ backgroundColor: label.color }}
              />
            ))}
            {card.labels.length > 5 && (
              <span className="text-[10px] font-medium text-muted-foreground">
                +{card.labels.length - 5}
              </span>
            )}
          </div>
        )}

        <div className="flex items-start gap-2">
          <p className="line-clamp-2 min-w-0 flex-1 text-sm leading-snug font-medium text-foreground">
            {card.title}
          </p>
          {card.completed && (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
          )}
        </div>

        {hasMeta && (
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
            {card.description && (
              <span className="inline-flex items-center" title="Has description">
                <AlignLeft className="size-3.5" />
                <span className="sr-only">Has description</span>
              </span>
            )}
            {card.priority !== "NONE" && (
              <span className="inline-flex items-center gap-1">
                <span
                  className={cn(
                    "size-1.5 shrink-0 rounded-full",
                    priorityMeta(card.priority).dot,
                  )}
                />
                <span
                  className={cn(
                    card.priority === "URGENT" &&
                      "text-rose-600 dark:text-rose-400",
                  )}
                >
                  {priorityMeta(card.priority).label}
                </span>
              </span>
            )}
            {card.storyPoints !== null && (
              <span className="inline-flex items-center gap-1">
                <Hash className="size-3" />
                {card.storyPoints}
              </span>
            )}
            {due && (
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5",
                  overdue
                    ? "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                    : "bg-muted/50",
                )}
              >
                <CalendarDays className="size-3" />
                {formatDueDate(due)}
              </span>
            )}
            {checklistTotal > 0 && (
              <span className="inline-flex items-center gap-1">
                <SquareCheckBig className="size-3.5" />
                {checklistDone}/{checklistTotal}
              </span>
            )}
            {card.attachments.length > 0 && (
              <span className="inline-flex items-center gap-1">
                <Paperclip className="size-3.5" />
                {card.attachments.length}
              </span>
            )}
            {card._count.comments > 0 && (
              <span className="inline-flex items-center gap-1">
                <MessageSquare className="size-3.5" />
                {card._count.comments}
              </span>
            )}
            {card.members.length > 0 && (
              <AvatarGroup className="ml-auto -space-x-1.5">
                {card.members.slice(0, 3).map(({ user }) => (
                  <UserAvatar
                    key={user.id}
                    name={user.name}
                    image={user.image}
                    size="xs"
                    className="ring-2 ring-card"
                  />
                ))}
              </AvatarGroup>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function ListDragPreview({
  list,
  cards,
}: {
  list: BoardList;
  cards: BoardCard[];
}) {
  return (
    <div className="kanban-list flex max-h-[68dvh] w-[286px] flex-col overflow-hidden rounded-xl shadow-[var(--glass-overlay-shadow)]">
      <div className="flex select-none items-center gap-1.5 px-3 pt-2.5 pb-1.5">
        <div className="flex min-w-0 flex-1 items-center gap-2 px-1 py-0.5">
          <span className="truncate text-sm font-semibold text-foreground">
            {list.title}
          </span>
          <span className="shrink-0 text-[11px] font-medium tabular-nums text-muted-foreground">
            {cards.length}
          </span>
        </div>
        <span className="grid size-7 place-items-center text-muted-foreground">
          <MoreHorizontal className="size-4" />
        </span>
      </div>

      <div className="min-h-0 flex-1 space-y-2 overflow-hidden px-2 py-1.5">
        {cards.slice(0, 5).map((card) => (
          <CardDragPreview key={card.id} card={card} />
        ))}
        {cards.length > 5 && (
          <div className="rounded-lg border border-dashed border-border/70 px-3 py-2 text-center text-[11px] text-muted-foreground">
            +{cards.length - 5} more cards
          </div>
        )}
        {cards.length === 0 && (
          <div className="grid min-h-16 place-items-center rounded-lg border border-dashed border-border text-[11px] text-muted-foreground">
            Drop cards here
          </div>
        )}
      </div>

      <div className="p-1.5 pt-0">
        <div className="flex h-9 items-center gap-2 rounded-md px-2 text-sm text-muted-foreground">
          <Plus className="size-4" />
          Add a card
        </div>
      </div>
    </div>
  );
}
