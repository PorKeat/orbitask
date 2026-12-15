"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Loader2, Search } from "lucide-react";
import { toast } from "sonner";

import { DateField } from "@/features/boards/components/date-field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { UserAvatar } from "@/components/user-avatar";
import type {
  BoardCard,
  BoardList,
  BoardSprint,
} from "@/features/boards/types";
import {
  moveCardToEnd,
  updateCard,
} from "@/features/cards/actions";
import { assignCardToSprint } from "@/features/sprints/actions";
import { formatDueDate } from "@/lib/format";
import { PRIORITY_OPTIONS, priorityMeta } from "@/lib/priorities";
import { cn } from "@/lib/utils";

type SortKey = "title" | "list" | "priority" | "due" | "points";

export function TableView({
  lists,
  sprints,
  canEdit,
  onOpenCard,
}: {
  lists: BoardList[];
  sprints: BoardSprint[];
  canEdit: boolean;
  onOpenCard: (cardId: string) => void;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("list");
  const [ascending, setAscending] = useState(true);
  const [pending, startTransition] = useTransition();

  const listName = useMemo(
    () => new Map(lists.map((list) => [list.id, list.title])),
    [lists],
  );

  const cards = useMemo(() => {
    const filtered = lists
      .flatMap((list) => list.cards)
      .filter((card) =>
        query.trim()
          ? card.title.toLowerCase().includes(query.trim().toLowerCase())
          : true,
      );
    const direction = ascending ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (sortKey === "title") return a.title.localeCompare(b.title) * direction;
      if (sortKey === "list")
        return (
          (listName.get(a.listId) ?? "").localeCompare(
            listName.get(b.listId) ?? "",
          ) * direction
        );
      if (sortKey === "priority") {
        const order = { NONE: 0, LOW: 1, MEDIUM: 2, HIGH: 3, URGENT: 4 };
        return (order[a.priority] - order[b.priority]) * direction;
      }
      if (sortKey === "points") {
        return ((a.storyPoints ?? -1) - (b.storyPoints ?? -1)) * direction;
      }
      const aTime = a.dueAt ? new Date(a.dueAt).getTime() : Number.MAX_VALUE;
      const bTime = b.dueAt ? new Date(b.dueAt).getTime() : Number.MAX_VALUE;
      return (aTime - bTime) * direction;
    });
  }, [lists, query, sortKey, ascending, listName]);

  function run(task: () => Promise<{ ok: boolean; error?: string }>) {
    startTransition(async () => {
      const result = await task();
      if (!result.ok) {
        toast.error(result.error ?? "Could not save the change.");
        return;
      }
      router.refresh();
    });
  }

  function header(key: SortKey, label: string) {
    const active = sortKey === key;
    return (
      <button
        type="button"
        onClick={() => {
          if (active) setAscending((value) => !value);
          else {
            setSortKey(key);
            setAscending(true);
          }
        }}
        className="inline-flex w-full items-center gap-1 text-left text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        {label}
        {active &&
          (ascending ? (
            <ArrowUp className="size-3" />
          ) : (
            <ArrowDown className="size-3" />
          ))}
      </button>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-card">
      <div className="flex flex-wrap items-center gap-2 border-b border-border/70 px-3 py-2.5 sm:px-4">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filter cards…"
            className="h-8 pl-8 text-xs"
            aria-label="Filter table cards"
          />
        </div>
        <span className="ml-auto text-[11px] text-muted-foreground">
          {cards.length} {cards.length === 1 ? "card" : "cards"}
        </span>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full min-w-[1080px] table-fixed border-collapse text-sm">
          <colgroup>
            <col className="w-8" />
            <col className="w-[32%]" />
            <col className="w-[15%]" />
            <col className="w-[9%]" />
            <col className="w-[12%]" />
            <col className="w-[12%]" />
            <col className="w-[7%]" />
            <col className="w-[13%]" />
            <col className="w-[12%]" />
          </colgroup>
          <thead className="sticky top-0 z-10 bg-muted">
            <tr className="border-b border-border/70">
              <th className="px-3 py-2" />
              <th className="px-3 py-2 text-left">{header("title", "Card")}</th>
              <th className="px-3 py-2 text-left">{header("list", "List")}</th>
              <th className="px-3 py-2 text-left">Assignees</th>
              <th className="px-3 py-2 text-left">
                {header("priority", "Priority")}
              </th>
              <th className="px-3 py-2 text-left">{header("due", "Due")}</th>
              <th className="px-3 py-2 text-left">
                {header("points", "Points")}
              </th>
              <th className="px-3 py-2 text-left">Sprint</th>
              <th className="px-3 py-2 text-left">Labels</th>
            </tr>
          </thead>
          <tbody>
            {cards.map((card) => (
              <TableRow
                key={card.id}
                card={card}
                lists={lists}
                sprints={sprints}
                canEdit={canEdit}
                pending={pending}
                onOpen={() => onOpenCard(card.id)}
                onMoveToList={(listId) =>
                  run(() => moveCardToEnd({ cardId: card.id, listId }))
                }
                onPriority={(priority) =>
                  run(() => updateCard({ cardId: card.id, priority }))
                }
                onDue={(date) =>
                  run(() =>
                    updateCard({
                      cardId: card.id,
                      dueAt: date ? date.toISOString() : null,
                    }),
                  )
                }
                onPoints={(value) =>
                  run(() =>
                    updateCard({
                      cardId: card.id,
                      storyPoints: value === "" ? null : Number(value),
                    }),
                  )
                }
                onSprint={(sprintId) =>
                  run(() =>
                    assignCardToSprint({ cardId: card.id, sprintId }),
                  )
                }
              />
            ))}
          </tbody>
        </table>
        {cards.length === 0 && (
          <p className="px-4 py-12 text-center text-sm text-muted-foreground">
            No cards match this filter.
          </p>
        )}
      </div>
    </div>
  );
}

function TableRow({
  card,
  lists,
  sprints,
  canEdit,
  pending,
  onOpen,
  onMoveToList,
  onPriority,
  onDue,
  onPoints,
  onSprint,
}: {
  card: BoardCard;
  lists: BoardList[];
  sprints: BoardSprint[];
  canEdit: boolean;
  pending: boolean;
  onOpen: () => void;
  onMoveToList: (listId: string) => void;
  onPriority: (priority: BoardCard["priority"]) => void;
  onDue: (date: Date | null) => void;
  onPoints: (value: string) => void;
  onSprint: (sprintId: string | null) => void;
}) {
  const [pointsDraft, setPointsDraft] = useState(
    card.storyPoints === null ? "" : String(card.storyPoints),
  );
  const priority = priorityMeta(card.priority);

  return (
    <tr className="border-b border-border/60 transition-colors hover:bg-muted/30">
      <td className="px-3 py-2 align-middle">
        <span
          className={cn("block size-2 rounded-full", priority.dot)}
          title={priority.label}
        />
      </td>
      <td className="min-w-0 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onOpen}
            className="min-w-0 flex-1 truncate text-left font-medium hover:underline"
            title={card.title}
          >
            {card.title}
          </button>
          {card.parent && (
            <span className="shrink-0 rounded border border-border/70 px-1 py-0.5 text-[10px] text-muted-foreground">
              {card.parent.title}
            </span>
          )}
        </div>
      </td>
      <td className="px-3 py-2" onClick={(event) => event.stopPropagation()}>
        {canEdit ? (
          <Select value={card.listId} onValueChange={onMoveToList}>
            <SelectTrigger size="sm" className="h-8 w-full rounded-lg border-border/70 bg-background/70 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {lists.map((list) => (
                <SelectItem key={list.id} value={list.id}>
                  {list.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <span className="block truncate text-xs text-muted-foreground">
            {lists.find((list) => list.id === card.listId)?.title ?? "—"}
          </span>
        )}
      </td>
      <td className="px-3 py-2">
        {card.members.length > 0 ? (
          <span className="flex -space-x-1.5">
            {card.members.slice(0, 3).map(({ user }) => (
              <UserAvatar
                key={user.id}
                name={user.name}
                image={user.image}
                size="xs"
                className="ring-2 ring-background"
              />
            ))}
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        )}
      </td>
      <td className="px-3 py-2">
        {canEdit ? (
          <Select value={card.priority} onValueChange={(value) => onPriority(value as BoardCard["priority"])}>
            <SelectTrigger size="sm" className="h-8 w-full rounded-lg border-border/70 bg-background/70 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PRIORITY_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className={cn("size-2 shrink-0 rounded-full", priority.dot)} />
            {priority.label}
          </span>
        )}
      </td>
      <td className="px-3 py-2">
        {canEdit ? (
          <DateField
            value={card.dueAt ? new Date(card.dueAt) : null}
            onChange={onDue}
            placeholder="No date"
            ariaLabel={`Due date for ${card.title}`}
          />
        ) : (
          <span className="text-xs text-muted-foreground">
            {card.dueAt ? formatDueDate(new Date(card.dueAt)) : "—"}
          </span>
        )}
      </td>
      <td className="px-3 py-2">
        {canEdit ? (
          <Input
            type="number"
            min={0}
            max={1000}
            value={pointsDraft}
            onChange={(event) => setPointsDraft(event.target.value)}
            onBlur={() => {
              if (pointsDraft !== (card.storyPoints === null ? "" : String(card.storyPoints))) {
                onPoints(pointsDraft);
              }
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
            }}
            className="h-8 w-full max-w-16 rounded-lg border-border/70 bg-background/70 text-xs tabular-nums"
            aria-label={`Story points for ${card.title}`}
            disabled={pending}
          />
        ) : (
          <span className="text-xs tabular-nums text-muted-foreground">
            {card.storyPoints ?? "—"}
          </span>
        )}
      </td>
      <td className="px-3 py-2">
        {canEdit ? (
          <Select
            value={card.sprintId ?? "__none"}
            onValueChange={(value) => onSprint(value === "__none" ? null : value)}
          >
            <SelectTrigger size="sm" className="h-8 w-full rounded-lg border-border/70 bg-background/70 text-xs">
              <SelectValue placeholder="Backlog" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none">Backlog</SelectItem>
              {sprints
                .filter((sprint) => sprint.status !== "COMPLETED")
                .map((sprint) => (
                  <SelectItem key={sprint.id} value={sprint.id}>
                    {sprint.name}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        ) : (
          <span className="block truncate text-xs text-muted-foreground">
            {card.sprint?.name ?? "Backlog"}
          </span>
        )}
      </td>
      <td className="px-3 py-2">
        <span className="flex flex-wrap gap-1">
          {card.labels.slice(0, 3).map(({ label }) => (
            <span
              key={label.id}
              className="inline-flex max-w-[110px] items-center gap-1 rounded-full border border-border/60 px-1.5 py-0.5 text-[10px]"
            >
              <span
                className="size-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: label.color }}
              />
              <span className="truncate">{label.name}</span>
            </span>
          ))}
        </span>
      </td>
    </tr>
  );
}
