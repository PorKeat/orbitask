"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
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
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { generateKeyBetween } from "fractional-indexing";
import { gsap } from "gsap";
import {
  CalendarDays,
  CheckCircle2,
  Loader2,
  MoreHorizontal,
  Paperclip,
  Plus,
  SquareCheckBig,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { UserAvatar } from "@/components/user-avatar";
import { BoardHeader } from "@/features/boards/components/board-header";
import { SortableList } from "@/features/boards/components/board-list";
import { CardDialog } from "@/features/cards/components/card-dialog";
import { useBoardRealtime } from "@/features/realtime/use-board-realtime";
import {
  applyFilters,
  emptyFilters,
  type BoardCard,
  type BoardFilters,
  type BoardList,
  type PresenceUser,
} from "@/features/boards/types";
import { moveCard } from "@/features/cards/actions";
import { createList, moveList } from "@/features/lists/actions";
import type { BoardData } from "@/lib/queries";
import { coverStyle } from "@/lib/covers";
import { formatDueDate, isOverdue } from "@/lib/format";
import { cn } from "@/lib/utils";

type WorkspaceBoard = {
  id: string;
  name: string;
  coverType: "GRADIENT" | "IMAGE";
  coverPreset: string;
  coverImagePath: string | null;
};

export function BoardView({
  board,
  currentUser,
  role,
  initialCardId,
  workspaceBoards,
}: {
  board: BoardData;
  currentUser: PresenceUser;
  role: Role;
  initialCardId: string | null;
  workspaceBoards: WorkspaceBoard[];
}) {
  const router = useRouter();
  const [lists, setLists] = useState<BoardList[]>(board.lists);
  const [filters, setFilters] = useState<BoardFilters>(emptyFilters());
  const [selectedCardId, setSelectedCardId] = useState<string | null>(
    initialCardId,
  );
  const [activeList, setActiveList] = useState<BoardList | null>(null);
  const [activeCard, setActiveCard] = useState<BoardCard | null>(null);
  const [addingList, setAddingList] = useState(false);
  const [listTitle, setListTitle] = useState("");
  const [creatingList, setCreatingList] = useState(false);
  const overlayRef = useRef<HTMLDivElement>(null);

  const { presence, connected } = useBoardRealtime({
    boardId: board.id,
    currentUserId: currentUser.id,
    onBoardEvent: () => router.refresh(),
  });

  useEffect(() => {
    setLists(board.lists);
  }, [board]);

  useEffect(() => {
    if (initialCardId) setSelectedCardId(initialCardId);
  }, [initialCardId]);

  const allCards = useMemo(
    () => lists.flatMap((list) => list.cards),
    [lists],
  );

  const selectedCard = selectedCardId
    ? allCards.find((card) => card.id === selectedCardId) ?? null
    : null;

  useEffect(() => {
    if (selectedCardId && !selectedCard) setSelectedCardId(null);
  }, [selectedCardId, selectedCard]);

  const filtered = useMemo(
    () =>
      new Map(
        lists.map((list) => [list.id, applyFilters(list.cards, filters)]),
      ),
    [lists, filters],
  );

  const activeListCards = activeList
    ? (filtered.get(activeList.id) ?? activeList.cards)
    : [];

  useEffect(() => {
    if (!activeCard && !activeList) return;
    const node = overlayRef.current;
    if (!node) return;

    gsap.set(node, { transformOrigin: "40% 20%" });
    const tween = gsap.fromTo(
      node,
      {
        opacity: 0,
        y: activeList ? 14 : 8,
        scale: activeList ? 0.97 : 0.94,
        rotate: activeList ? -1.2 : 0.4,
      },
      {
        opacity: 1,
        y: 0,
        scale: activeList ? 1.015 : 1.02,
        rotate: activeList ? 1.4 : 2.5,
        duration: 0.26,
        ease: "power3.out",
      },
    );

    return () => {
      tween.kill();
    };
  }, [activeCard?.id, activeList?.id]);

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
      setActiveCard(
        allCards.find((card) => card.id === event.active.id) ?? null,
      );
      setActiveList(null);
    } else if (data?.type === "list") {
      setActiveList(
        lists.find((list) => list.id === event.active.id) ?? null,
      );
      setActiveCard(null);
    }
  }

  function finishDrag() {
    document.body.style.cursor = "";
    setActiveCard(null);
    setActiveList(null);
  }

  function moveListTo(oldIndex: number, newIndex: number) {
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
    void moveList({ listId: movedList.id, position }).then((result) => {
      if (!result.ok) toast.error(result.error);
      router.refresh();
    });
  }

  function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    finishDrag();
    if (!over) return;

    const activeData = active.data.current;
    const overData = over.data.current;

    if (activeData?.type === "card") {
      const sourceList = lists.find(
        (list) => list.id === activeData.listId,
      );
      if (!sourceList) return;

      let targetListId: string | null = null;
      if (overData?.type === "card") targetListId = overData.listId;
      if (overData?.type === "list-end") targetListId = overData.listId;
      if (overData?.type === "list") targetListId = overData.listId;
      if (!targetListId) return;

      const targetList = lists.find((list) => list.id === targetListId);
      if (!targetList) return;
      const card = sourceList.cards.find((item) => item.id === active.id);
      if (!card) return;

      if (sourceList.id === targetList.id) {
        const oldIndex = sourceList.cards.findIndex(
          (item) => item.id === active.id,
        );
        const newIndex =
          overData?.type === "card"
            ? sourceList.cards.findIndex((item) => item.id === over.id)
            : sourceList.cards.length - 1;
        if (oldIndex === newIndex || newIndex < 0) return;

        const reordered = arrayMove(sourceList.cards, oldIndex, newIndex);
        const previous = reordered[newIndex - 1]?.position ?? null;
        const next = reordered[newIndex + 1]?.position ?? null;
        const position = generateKeyBetween(previous, next);
        const updated = reordered.map((item) =>
          item.id === active.id ? { ...item, position } : item,
        );
        setLists((current) =>
          current.map((list) =>
            list.id === sourceList.id ? { ...list, cards: updated } : list,
          ),
        );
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

      const targetCards = [...targetList.cards];
      const insertAt =
        overData?.type === "card"
          ? Math.max(
              0,
              targetCards.findIndex((item) => item.id === over.id),
            )
          : targetCards.length;
      const previous = targetCards[insertAt - 1]?.position ?? null;
      const next = targetCards[insertAt]?.position ?? null;
      const position = generateKeyBetween(previous, next);
      const movedCard = { ...card, listId: targetList.id, position };
      targetCards.splice(insertAt, 0, movedCard);

      setLists((current) =>
        current.map((list) => {
          if (list.id === sourceList.id) {
            return {
              ...list,
              cards: list.cards.filter((item) => item.id !== card.id),
            };
          }
          if (list.id === targetList.id) {
            return { ...list, cards: targetCards };
          }
          return list;
        }),
      );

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

  const background =
    board.coverType === "IMAGE" && board.coverImagePath
      ? {
          backgroundImage: `url(/api/board-cover/${board.id})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
        }
      : { backgroundImage: coverStyle(board.coverPreset) };

  return (
    <div className="relative flex h-full min-h-0 flex-col overflow-hidden bg-background">
      <div className="shrink-0 border-b border-border/70 bg-background">
        <div className="h-0.5 w-full" style={background} />
        <BoardHeader
          board={board}
          role={role}
          currentUser={currentUser}
          presence={presence}
          connected={connected}
          cards={allCards}
          workspaceBoards={workspaceBoards.map((item) => ({
            id: item.id,
            name: item.name,
          }))}
          filters={filters}
          onFiltersChange={setFilters}
          onOpenCard={setSelectedCardId}
        />
      </div>

      <DndContext
        id="board-dnd"
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={finishDrag}
      >
        <div className="relative flex min-h-0 flex-1 items-start gap-3 overflow-x-auto overflow-y-hidden bg-muted/25 px-3 py-3 sm:px-4">
          <SortableContext
            items={lists.map((list) => list.id)}
            strategy={horizontalListSortingStrategy}
          >
            {lists.map((list, index) => (
              <SortableList
                key={list.id}
                list={list}
                cards={filtered.get(list.id) ?? list.cards}
                index={index}
                total={lists.length}
                onMove={moveListTo}
                onOpenCard={setSelectedCardId}
              />
            ))}
          </SortableContext>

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
        </div>

        <DragOverlay
          dropAnimation={{
            duration: 220,
            easing: "cubic-bezier(0.2, 0, 0, 1)",
          }}
        >
          {activeCard ? (
            <div ref={overlayRef} className="w-[286px] will-change-transform">
              <CardDragPreview
                card={activeCard}
                className="shadow-2xl shadow-black/45"
              />
            </div>
          ) : activeList ? (
            <div ref={overlayRef} className="w-[286px] will-change-transform">
              <ListDragPreview
                list={activeList}
                cards={activeListCards}
              />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {selectedCard && (
        <CardDialog
          open={Boolean(selectedCard)}
          onOpenChange={(open) => {
            if (!open) setSelectedCardId(null);
          }}
          card={selectedCard}
          listName={
            lists.find((list) => list.id === selectedCard.listId)?.title ??
            "List"
          }
          boardId={board.id}
          labels={board.labels}
          members={board.workspace.members}
          currentUser={currentUser}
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
    checklistTotal > 0 ||
    card.attachments.length > 0 ||
    card.members.length > 0;

  return (
    <div
      className={cn(
        "kanban-card overflow-hidden rounded-xl",
        className,
      )}
    >
      <div className="p-3.5">
        <div className="flex items-start gap-2">
          <p className="line-clamp-2 min-w-0 flex-1 text-sm leading-snug font-medium text-foreground">
            {card.title}
          </p>
          {card.completed && (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
          )}
        </div>

        {card.description && (
          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
            {card.description}
          </p>
        )}

        {card.labels.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {card.labels.slice(0, 2).map(({ label }) => (
              <span
                key={label.id}
                className="inline-flex max-w-full items-center gap-1 rounded-full bg-muted/50 px-1.5 py-0.5 text-[11px] font-medium text-foreground/75 ring-1 ring-border/50"
              >
                <span
                  className="size-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: label.color }}
                />
                <span className="truncate">{label.name}</span>
              </span>
            ))}
          </div>
        )}

        {hasMeta && (
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
            {due && (
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-1.5 py-0.5",
                  overdue
                    ? "bg-rose-500/12 text-rose-700 dark:text-rose-300"
                    : "bg-muted/60",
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
            {card.members.length > 0 && (
              <span className="ml-auto flex -space-x-1.5">
                {card.members.slice(0, 3).map(({ user }) => (
                  <UserAvatar
                    key={user.id}
                    name={user.name}
                    image={user.image}
                    size="sm"
                    className="size-5 text-[8px] ring-2 ring-background"
                  />
                ))}
              </span>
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
    <div className="kanban-list flex max-h-[68dvh] w-[286px] flex-col overflow-hidden rounded-lg shadow-2xl shadow-black/45">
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
