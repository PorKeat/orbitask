"use client";

import {
  memo,
  useEffect,
  useOptimistic,
  useState,
  useTransition,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { useRouter } from "next/navigation";
import {
  AlignLeft,
  ArrowDownUp,
  ArrowLeft,
  ArrowRight,
  Archive,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Eraser,
  Hash,
  Loader2,
  Gauge,
  MessageSquare,
  MoreHorizontal,
  Palette,
  Paperclip,
  Pencil,
  Plus,
  SquareCheckBig,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useDroppable } from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { ColorPicker } from "@/components/ui/color-picker";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { StepTypeIcon } from "@/components/step-type-icon";
import { UserAvatar } from "@/components/user-avatar";
import { archiveCard, createCard, updateCard } from "@/features/cards/actions";
import { CardCover } from "@/features/cards/components/card-cover";
import {
  archiveList,
  clearCompletedCards,
  deleteList,
  duplicateList,
  renameList,
  updateListColor,
  updateListSortMode,
  updateListWipLimit,
} from "@/features/lists/actions";
import type { BoardCard, BoardList } from "@/features/boards/types";
import { WORKSPACE_COLORS } from "@/lib/covers";
import { formatDueDate, isOverdue } from "@/lib/format";
import { enqueueOfflineMutation } from "@/lib/offline-queue";
import { PRIORITY_OPTIONS, priorityMeta } from "@/lib/priorities";
import { stepTypeShowsCardBadge } from "@/lib/step-types";
import { cn } from "@/lib/utils";
import {
  cardWorkflowNode,
  type BoardWorkflow,
} from "@/lib/workflow";

export const SortableList = memo(function SortableList({
  list,
  cards,
  index,
  total,
  boardId,
  userId,
  workflow,
  canEdit,
  onMove,
  onOpenCard,
  selecting,
  selectedIds,
  onToggleSelect,
}: {
  list: BoardList;
  cards: BoardCard[];
  index: number;
  total: number;
  boardId: string;
  userId: string;
  workflow: BoardWorkflow;
  canEdit: boolean;
  onMove: (from: number, to: number) => void;
  onOpenCard: (cardId: string) => void;
  selecting: boolean;
  selectedIds: Set<string>;
  onToggleSelect: (cardId: string) => void;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [wipOpen, setWipOpen] = useState(false);
  const [wipDraft, setWipDraft] = useState(
    list.wipLimit ? String(list.wipLimit) : "",
  );
  const [title, setTitle] = useState(list.title);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [colorOpen, setColorOpen] = useState(false);
  const [colorDraft, setColorDraft] = useState(list.color ?? "");
  const [clearOpen, setClearOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [pending, startTransition] = useTransition();
  const [adding, setAdding] = useState(false);
  const completedCount = list.cards.filter((card) => card.completed).length;

  const {
    setNodeRef,
    transform,
    transition,
    attributes,
    listeners,
    isDragging,
  } = useSortable({
    id: list.id,
    data: { type: "list", listId: list.id },
    transition: { duration: 240, easing: "cubic-bezier(0.2, 0, 0, 1)" },
    disabled: !canEdit,
  });

  const { setNodeRef: setEndRef, isOver } = useDroppable({
    id: `end-${list.id}`,
    data: { type: "list-end", listId: list.id },
  });

  useEffect(() => {
    setTitle(list.title);
  }, [list.title]);

  useEffect(() => {
    try {
      setCollapsed(
        window.localStorage.getItem(`orbitask-list-collapsed:${list.id}`) ===
          "true",
      );
    } catch {
      setCollapsed(false);
    }
  }, [list.id]);

  function toggleCollapsed() {
    const next = !collapsed;
    setCollapsed(next);
    try {
      window.localStorage.setItem(
        `orbitask-list-collapsed:${list.id}`,
        String(next),
      );
    } catch {
      // Storage can be unavailable in private mode.
    }
  }

  function saveColor() {
    startTransition(async () => {
      const result = await updateListColor({
        listId: list.id,
        color: colorDraft || null,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("List color updated.");
      setColorOpen(false);
      router.refresh();
    });
  }

  function changeSort(sortMode: "MANUAL" | "DUE" | "PRIORITY" | "CREATED") {
    startTransition(async () => {
      const result = await updateListSortMode({ listId: list.id, sortMode });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("List sorting updated.");
      router.refresh();
    });
  }

  function archive() {
    startTransition(async () => {
      const result = await archiveList(list.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("List archived.");
      router.refresh();
    });
  }

  function duplicate() {
    startTransition(async () => {
      const result = await duplicateList(list.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("List duplicated.");
      router.refresh();
    });
  }

  function clearCompleted() {
    startTransition(async () => {
      const result = await clearCompletedCards(list.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(
        result.data.count > 0
          ? `${result.data.count} completed ${result.data.count === 1 ? "card" : "cards"} cleared.`
          : "No completed cards to clear.",
      );
      setClearOpen(false);
      router.refresh();
    });
  }

  function saveTitle() {
    setEditing(false);
    if (!title.trim() || title.trim() === list.title) {
      setTitle(list.title);
      return;
    }
    startTransition(async () => {
      const result = await renameList({ listId: list.id, title });
      if (!result.ok) {
        toast.error(result.error);
        setTitle(list.title);
        return;
      }
      router.refresh();
    });
  }

  const headerContent = (
          <div
            className="flex select-none items-center gap-1.5 px-3 pt-2.5 pb-1.5"
            onPointerDown={(event: ReactPointerEvent<HTMLDivElement>) => {
          if (!canEdit) return;
          if (event.pointerType === "touch" || event.button !== 0) return;
          if (
            event.target instanceof Element &&
            event.target.closest('[data-drag-keyboard]')
          ) {
            return;
          }
          listeners?.onPointerDown?.(event);
        }}
        style={{ cursor: canEdit ? (isDragging ? "grabbing" : "grab") : "default" }}
      >
        <Button
          variant="ghost"
          size="icon-xs"
          className="shrink-0 text-muted-foreground hover:bg-muted hover:text-foreground"
          onClick={toggleCollapsed}
          onPointerDown={(event) => event.stopPropagation()}
          aria-label={
            collapsed
              ? `Expand ${list.title} list`
              : `Collapse ${list.title} list`
          }
          aria-expanded={!collapsed}
        >
          {collapsed ? (
            <ChevronRight className="size-3.5" />
          ) : (
            <ChevronDown className="size-3.5" />
          )}
        </Button>

        {editing ? (
          <Input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            onBlur={saveTitle}
            onKeyDown={(event) => {
              if (event.key === "Enter") saveTitle();
              if (event.key === "Escape") {
                setTitle(list.title);
                setEditing(false);
              }
            }}
            aria-label="List title"
            className="h-7 flex-1 bg-muted text-sm font-semibold text-foreground"
            autoFocus
            maxLength={80}
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              if (canEdit) setEditing(true);
            }}
            className={cn(
              "flex min-w-0 flex-1 items-center gap-2 rounded px-1 py-0.5 text-left",
              !canEdit && "cursor-default",
            )}
          >
            {list.color && (
              <span
                className="size-2 shrink-0 rounded-full ring-1 ring-black/10 dark:ring-white/15"
                style={{ backgroundColor: list.color }}
                aria-hidden="true"
              />
            )}
            <span className="truncate text-sm font-semibold text-foreground">
              {list.title}
            </span>
            <span
              className={cn(
                "shrink-0 text-[11px] font-medium tabular-nums",
                list.wipLimit && cards.length > list.wipLimit
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-muted-foreground",
              )}
              title={
                list.wipLimit
                  ? `${cards.length} of ${list.wipLimit} WIP limit`
                  : undefined
              }
            >
              {cards.length}
              {list.wipLimit ? `/${list.wipLimit}` : ""}
            </span>
          </button>
        )}

        {canEdit && (
        <Button
          variant="ghost"
          size="icon-xs"
          data-drag-keyboard
          className="sr-only focus:not-sr-only focus:inline-flex focus:h-6 focus:w-auto focus:items-center focus:rounded focus:border focus:border-border focus:bg-background focus:px-1.5 focus:text-[10px] focus:font-medium focus:text-foreground focus:shadow-sm"
          aria-label={`Move ${list.title} list`}
          {...attributes}
          {...listeners}
        >
          Move
        </Button>
        )}

        {canEdit && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-xs"
              className="text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label={`${list.title} list menu`}
            >
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="z-[70] w-56">
            <DropdownMenuLabel>List</DropdownMenuLabel>
            <DropdownMenuItem
              disabled={pending}
              onSelect={() => setEditing(true)}
            >
              <Pencil className="size-4" />
              Rename list
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={pending}
              onSelect={() => {
                setColorDraft(list.color ?? "");
                setColorOpen(true);
              }}
            >
              <Palette className="size-4" />
              List color
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={pending}
              onSelect={() => {
                setWipDraft(list.wipLimit ? String(list.wipLimit) : "");
                setWipOpen(true);
              }}
            >
              <Gauge className="size-4" />
              Set WIP limit
            </DropdownMenuItem>
            {total > 1 && (
              <>
                <DropdownMenuItem
                  disabled={pending || index === 0}
                  onSelect={() => onMove(index, index - 1)}
                >
                  <ArrowLeft className="size-4" />
                  Move left
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={pending || index === total - 1}
                  onSelect={() => onMove(index, index + 1)}
                >
                  <ArrowRight className="size-4" />
                  Move right
                </DropdownMenuItem>
              </>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Cards</DropdownMenuLabel>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <ArrowDownUp className="size-4" />
                Sort cards
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="z-[80] w-44">
                <DropdownMenuRadioGroup
                  value={list.sortMode}
                  onValueChange={(value) =>
                    changeSort(
                      value as "MANUAL" | "DUE" | "PRIORITY" | "CREATED",
                    )
                  }
                >
                  <DropdownMenuRadioItem value="MANUAL">
                    Manual
                  </DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="DUE">
                    Due date
                  </DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="PRIORITY">
                    Priority
                  </DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="CREATED">
                    Created date
                  </DropdownMenuRadioItem>
                </DropdownMenuRadioGroup>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuItem
              disabled={pending || completedCount === 0}
              onSelect={() => setClearOpen(true)}
            >
              <Eraser className="size-4" />
              Clear completed
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>List management</DropdownMenuLabel>
            <DropdownMenuItem disabled={pending} onSelect={duplicate}>
              <Copy className="size-4" />
              Duplicate list
            </DropdownMenuItem>
            <DropdownMenuItem disabled={pending} onSelect={archive}>
              <Archive className="size-4" />
              Archive list
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={pending}
              variant="destructive"
              onSelect={() => setDeleteOpen(true)}
            >
              <Trash2 className="size-4" />
              Delete list
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        )}
          </div>
  );

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "kanban-list flex max-h-full w-[286px] shrink-0 flex-col overflow-hidden rounded-xl",
        isDragging && "opacity-50",
      )}
    >
      {canEdit ? (
      <ContextMenu>
        <ContextMenuTrigger asChild>
          {headerContent}
        </ContextMenuTrigger>
        <ContextMenuContent className="z-[70] w-56">
          <ContextMenuLabel>Cards</ContextMenuLabel>
          <ContextMenuItem
            disabled={pending}
            onSelect={() => {
              if (collapsed) toggleCollapsed();
              setAdding(true);
            }}
          >
            <Plus className="size-4" />
            Add a card
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuLabel>List</ContextMenuLabel>
          <ContextMenuItem disabled={pending} onSelect={() => setEditing(true)}>
            <Pencil className="size-4" />
            Rename list
          </ContextMenuItem>
          <ContextMenuItem
            disabled={pending}
            onSelect={() => {
              setColorDraft(list.color ?? "");
              setColorOpen(true);
            }}
          >
            <Palette className="size-4" />
            List color
          </ContextMenuItem>
          <ContextMenuItem
            disabled={pending}
            onSelect={() => {
              setWipDraft(list.wipLimit ? String(list.wipLimit) : "");
              setWipOpen(true);
            }}
          >
            <Gauge className="size-4" />
            Set WIP limit
          </ContextMenuItem>
          {total > 1 && (
            <>
              <ContextMenuItem
                disabled={pending || index === 0}
                onSelect={() => onMove(index, index - 1)}
              >
                <ArrowLeft className="size-4" />
                Move left
              </ContextMenuItem>
              <ContextMenuItem
                disabled={pending || index === total - 1}
                onSelect={() => onMove(index, index + 1)}
              >
                <ArrowRight className="size-4" />
                Move right
              </ContextMenuItem>
            </>
          )}
          <ContextMenuSeparator />
          <ContextMenuLabel>List management</ContextMenuLabel>
          <ContextMenuItem disabled={pending} onSelect={archive}>
            <Archive className="size-4" />
            Archive list
          </ContextMenuItem>
          <ContextMenuItem
            disabled={pending}
            variant="destructive"
            onSelect={() => setDeleteOpen(true)}
          >
            <Trash2 className="size-4" />
            Delete list
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
      ) : (
        headerContent
      )}

      {!collapsed && (
        <>
      <div
        data-slot="card-scroll"
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
      >
        <div className="space-y-2 px-2 py-1.5">
          <SortableContext
            items={cards.map((card) => card.id)}
            strategy={verticalListSortingStrategy}
          >
            {cards.map((card) => (
              <SortableCard
                key={card.id}
                card={card}
                boardId={boardId}
                workflow={workflow}
                canEdit={canEdit}
                selecting={selecting}
                selected={selectedIds.has(card.id)}
                onOpenCard={onOpenCard}
                onToggleSelect={onToggleSelect}
              />
            ))}
          </SortableContext>

          <div
            ref={setEndRef}
            className={cn(
              "rounded-xl border border-transparent transition-colors",
              isOver && "border-foreground/30 bg-foreground/5",
            )}
          />
        </div>
      </div>

      <div className="p-1.5 pt-0">
        {canEdit ? (
          adding ? (
            <AddCardComposer
              listId={list.id}
              userId={userId}
              onDone={() => setAdding(false)}
            />
          ) : (
            <Button
              variant="ghost"
              className="h-8 w-full justify-start gap-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              onClick={() => setAdding(true)}
            >
              <Plus className="size-4" />
              Add a card
            </Button>
          )
        ) : null}
      </div>
        </>
      )}

      <Dialog open={wipOpen} onOpenChange={setWipOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Work in progress limit</DialogTitle>
            <DialogDescription>
              Warn when this list has more than the limit. Leave empty for no
              limit.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Label htmlFor="wip-limit">Limit</Label>
            <Input
              id="wip-limit"
              type="number"
              min={0}
              max={999}
              value={wipDraft}
              onChange={(event) => setWipDraft(event.target.value)}
              placeholder="No limit"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setWipOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                startTransition(async () => {
                  const result = await updateListWipLimit({
                    listId: list.id,
                    wipLimit: wipDraft === "" ? null : Number(wipDraft),
                  });
                  if (!result.ok) {
                    toast.error(result.error);
                    return;
                  }
                  setWipOpen(false);
                  router.refresh();
                });
              }}
              disabled={pending}
            >
              {pending && <Loader2 className="size-4 animate-spin" />}
              Save limit
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={colorOpen} onOpenChange={setColorOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>List color</DialogTitle>
            <DialogDescription>
              Use a color to group this list visually. Leave it empty for no
              color.
            </DialogDescription>
          </DialogHeader>
          <ColorPicker
            value={colorDraft}
            onChange={setColorDraft}
            presets={WORKSPACE_COLORS}
            allowClear
            clearLabel="No color"
          />
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setColorOpen(false)}
              disabled={pending}
            >
              Cancel
            </Button>
            <Button onClick={saveColor} disabled={pending}>
              {pending && <Loader2 className="size-4 animate-spin" />}
              Save color
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={clearOpen} onOpenChange={setClearOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear completed cards?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes {completedCount} completed{" "}
              {completedCount === 1 ? "card" : "cards"} from “{list.title}”.
              This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={(event) => {
                event.preventDefault();
                clearCompleted();
              }}
            >
              {pending && <Loader2 className="size-4 animate-spin" />}
              Clear cards
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{list.title}”?</AlertDialogTitle>
            <AlertDialogDescription>
              This deletes the list and all {cards.length} cards inside it. This
              cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={(event) => {
                event.preventDefault();
                startTransition(async () => {
                  const result = await deleteList(list.id);
                  if (!result.ok) {
                    toast.error(result.error);
                    return;
                  }
                  toast.success("List deleted.");
                  setDeleteOpen(false);
                  router.refresh();
                });
              }}
            >
              {pending && <Loader2 className="size-4 animate-spin" />}
              Delete list
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
});

function AddCardComposer({
  listId,
  userId,
  onDone,
}: {
  listId: string;
  userId: string;
  onDone: () => void;
}) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [pending, startTransition] = useTransition();

  function submit() {
    const title = value.trim();
    if (!title) {
      onDone();
      return;
    }
    if (!navigator.onLine) {
      startTransition(async () => {
        await enqueueOfflineMutation(userId, {
          type: "create-card",
          payload: { listId, title, clientId: crypto.randomUUID() },
        });
        toast.success("Card queued. It will appear after sync.");
        setValue("");
        onDone();
      });
      return;
    }
    startTransition(async () => {
      const result = await createCard({ listId, title });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setValue("");
      router.refresh();
      onDone();
    });
  }

  return (
    <div className="kanban-card rounded-xl p-2 transition-colors focus-within:border-foreground/20">
      <Textarea
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="Enter a title…"
        rows={1}
        maxLength={250}
        autoFocus
        disabled={pending}
        aria-label="New card title"
        className="min-h-9 max-h-32 resize-none border-0 bg-transparent px-1 py-0.5 text-sm leading-snug text-foreground shadow-none placeholder:text-muted-foreground focus-visible:ring-0 dark:bg-transparent"
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            submit();
          }
          if (event.key === "Escape") onDone();
        }}
      />
      <div className="mt-1.5 flex items-center gap-1.5">
        <Button
          size="sm"
          className="h-7 px-2.5"
          onClick={submit}
          disabled={pending}
        >
          {pending ? <Loader2 className="size-3.5 animate-spin" /> : null}
          Add card
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-2 text-muted-foreground hover:bg-muted/70 hover:text-foreground"
          onClick={onDone}
        >
          Cancel
        </Button>
      </div>
    </div>
  );
}

const SortableCard = memo(function SortableCard({
  card,
  boardId,
  workflow,
  canEdit,
  onOpenCard,
  onToggleSelect,
  selecting,
  selected,
}: {
  card: BoardCard;
  boardId: string;
  workflow: BoardWorkflow;
  canEdit: boolean;
  onOpenCard: (cardId: string) => void;
  onToggleSelect: (cardId: string) => void;
  selecting: boolean;
  selected: boolean;
}) {
  const {
    setNodeRef,
    transform,
    transition,
    attributes,
    listeners,
    isDragging,
  } = useSortable({
    id: card.id,
    data: { type: "card", listId: card.listId, cardId: card.id },
    transition: { duration: 200, easing: "cubic-bezier(0.2, 0, 0, 1)" },
    disabled: selecting || !canEdit,
  });
  const cover = card.attachments.find((attachment) => attachment.isCover);
  const previewImage =
    cover ??
    card.attachments.find((attachment) =>
      attachment.mimeType.startsWith("image/"),
    );
  const checklists = card.checklists;
  const checklistTotal = checklists.reduce(
    (total, checklist) => total + checklist.items.length,
    0,
  );
  const checklistDone = checklists.reduce(
    (total, checklist) =>
      total + checklist.items.filter((item) => item.done).length,
    0,
  );
  const due = card.dueAt ? new Date(card.dueAt) : null;
  const router = useRouter();
  const overdue = due ? isOverdue(due) && !card.completed : false;
  const workflowNode = cardWorkflowNode(workflow, card);
  const [menuPending, startMenuTransition] = useTransition();
  const [completed, setCompleted] = useOptimistic(card.completed);

  function handleOpen() {
    if (selecting) onToggleSelect(card.id);
    else onOpenCard(card.id);
  }

  function copyCardLink() {
    const url = `${window.location.origin}/b/${boardId}?card=${card.id}`;
    navigator.clipboard
      .writeText(url)
      .then(() => toast.success("Card link copied."))
      .catch(() => toast.error("Could not copy the card link."));
  }

  function setCardPriority(
    priority: (typeof PRIORITY_OPTIONS)[number]["value"],
  ) {
    startMenuTransition(async () => {
      const result = await updateCard({ cardId: card.id, priority });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Priority updated.");
      router.refresh();
    });
  }

  function toggleCardCompleted() {
    startMenuTransition(async () => {
      setCompleted(!card.completed);
      const result = await updateCard({
        cardId: card.id,
        completed: !card.completed,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(card.completed ? "Card reopened." : "Card completed.");
      router.refresh();
    });
  }

  function archiveThisCard() {
    startMenuTransition(async () => {
      const result = await archiveCard(card.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Card archived.");
      router.refresh();
    });
  }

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
      ref={setNodeRef}
      data-card-id={card.id}
      data-dragging={isDragging ? "" : undefined}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "group relative rounded-xl",
        isDragging &&
          "bg-brand/5 outline-1 outline-dashed outline-brand/50 -outline-offset-1 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-200",
        selecting &&
          selected &&
          "rounded-xl ring-2 ring-brand ring-offset-2 ring-offset-muted/25",
      )}
      onPointerDown={(event) => {
        if (!canEdit || event.button !== 0) return;
        listeners?.onPointerDown?.(event);
      }}
    >
      <div className={cn(isDragging && "invisible")}>
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <button
            type="button"
            onClick={handleOpen}
            aria-pressed={selecting ? selected : undefined}
            className="kanban-card block w-full overflow-hidden rounded-xl text-left transition-colors duration-150 hover:border-foreground/20 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
        {selecting && (
          <span
            className={cn(
              "absolute top-2 left-2 z-10 grid size-5 place-items-center rounded-full border shadow-sm",
              selected
                ? "border-brand bg-brand text-white"
                : "border-border bg-background text-transparent",
            )}
            aria-hidden
          >
            <Check className="size-3.5" />
          </span>
        )}
        {previewImage && (
          <CardCover
            attachmentId={previewImage.id}
            className="h-32 w-full"
            sizes="286px"
          />
        )}

        <span className="block p-3.5" data-card-body>
          {card.labels.length > 0 && (
            <span className="mb-2 flex flex-wrap items-center gap-1 pr-8">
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
            </span>
          )}

          <span className="flex items-start gap-2 pr-8">
            <span className="line-clamp-2 min-w-0 flex-1 text-sm leading-snug font-medium text-foreground">
              {card.title}
            </span>
          </span>

          {workflowNode && stepTypeShowsCardBadge(workflowNode) && (
            <span className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-md border border-border/70 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
              <span
                className="size-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: workflowNode.color }}
              />
              <span className="truncate">{workflowNode.label}</span>
              {workflowNode.stepType &&
                workflowNode.stepType.id !== "standard" && (
                  <span style={{ color: workflowNode.stepType.color }}>
                    <StepTypeIcon
                      icon={workflowNode.stepType.icon}
                      className="size-3"
                    />
                  </span>
                )}
            </span>
          )}

          {hasMeta && (
            <span className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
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
                <span className="ml-auto flex -space-x-1.5">
                  {card.members.slice(0, 3).map(({ user }) => (
                    <UserAvatar
                      key={user.id}
                      name={user.name}
                      image={user.image}
                      size="xs"
                      className="ring-2 ring-card"
                    />
                  ))}
                </span>
              )}
            </span>
          )}
        </span>
          </button>
        </ContextMenuTrigger>
        <ContextMenuContent className="w-56">
          <ContextMenuItem
            disabled={menuPending}
            onSelect={() => onOpenCard(card.id)}
          >
            <ArrowRight className="size-4" />
            Open card
          </ContextMenuItem>
          <ContextMenuItem disabled={menuPending} onSelect={copyCardLink}>
            <Copy className="size-4" />
            Copy card link
          </ContextMenuItem>
          {canEdit && (
            <>
              <ContextMenuSeparator />
              <ContextMenuItem
                disabled={menuPending}
                onSelect={toggleCardCompleted}
              >
                <CheckCircle2 className="size-4" />
                {card.completed ? "Mark incomplete" : "Mark complete"}
              </ContextMenuItem>
              <ContextMenuSub>
                <ContextMenuSubTrigger disabled={menuPending}>
                  <span
                    className={cn(
                      "size-2 rounded-full",
                      priorityMeta(card.priority).dot,
                    )}
                  />
                  Priority
                </ContextMenuSubTrigger>
                <ContextMenuSubContent className="w-44">
                  {PRIORITY_OPTIONS.map((option) => (
                    <ContextMenuItem
                      key={option.value}
                      disabled={menuPending}
                      onSelect={() => setCardPriority(option.value)}
                    >
                      <span
                        className={cn("size-2 rounded-full", option.dot)}
                      />
                      {option.label}
                      {card.priority === option.value && (
                        <Check className="ml-auto size-3.5" />
                      )}
                    </ContextMenuItem>
                  ))}
                </ContextMenuSubContent>
              </ContextMenuSub>
              <ContextMenuSeparator />
              <ContextMenuItem
                disabled={menuPending}
                onSelect={archiveThisCard}
              >
                <Archive className="size-4" />
                Archive card
              </ContextMenuItem>
            </>
          )}
        </ContextMenuContent>
      </ContextMenu>
      </div>

      {!selecting && canEdit && (
        <button
          type="button"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation();
            toggleCardCompleted();
          }}
          aria-label={
            completed ? "Mark card incomplete" : "Mark card complete"
          }
          aria-pressed={completed}
          title={completed ? "Mark incomplete" : "Mark complete"}
          className={cn(
            "absolute top-1.5 right-1.5 z-10 grid size-6 place-items-center rounded-full border shadow-sm transition-[opacity,transform,background-color,border-color,color] duration-200 ease-out focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
            isDragging && "invisible",
            completed
              ? "scale-100 border-emerald-500 bg-emerald-500 text-white opacity-100"
              : "scale-75 border-border/80 bg-background/85 text-emerald-600 opacity-0 group-hover:scale-100 group-hover:opacity-100 group-focus-within:scale-100 group-focus-within:opacity-100 hover:border-emerald-500/70 max-sm:scale-100 max-sm:opacity-100",
          )}
        >
          <Check
            className={cn(
              "size-3.5 transition-[transform,opacity] duration-200",
              completed
                ? "scale-100 opacity-100"
                : "scale-50 opacity-0 group-hover:scale-90 group-hover:opacity-60",
            )}
          />
        </button>
      )}

      {canEdit && (
        <Button
          variant="secondary"
          size="icon-xs"
          data-drag-keyboard
          className={cn(
            "pointer-events-none absolute top-1.5 left-1.5 z-10 h-5 w-auto rounded border border-border bg-background px-1 text-[10px] font-medium text-foreground opacity-0 shadow-sm focus-visible:pointer-events-auto focus-visible:opacity-100",
            isDragging && "invisible",
          )}
          aria-label={`Move ${card.title}`}
          {...attributes}
          {...listeners}
        >
          Move
        </Button>
      )}
    </div>
  );
});
