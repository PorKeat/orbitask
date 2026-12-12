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
import { PRIORITY_OPTIONS, priorityMeta } from "@/lib/priorities";
import { cn } from "@/lib/utils";

type SortKey = "title" | "list" | "priority" | "due" | "points";

export function TableView({
  lists,
  sprints,
  onOpenCard,
}: {
  lists: BoardList[];
  sprints: BoardSprint[];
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
        className="inline-flex items-center gap-1 text-left text-[11px] font-medium tracking-wide text-muted-foreground uppercase"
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
    <div className="flex min-h-0 flex-1 flex-col bg-background">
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
        <table className="w-full min-w-[980px] border-collapse text-sm">
          <thead className="sticky top-0 z-10 bg-muted/70 backdrop-blur-sm">
            <tr className="border-b border-border/70">
              <th className="w-8 px-3 py-2" />
              <th className="px-3 py-2">{header("title", "Card")}</th>
              <th className="w-40 px-3 py-2">{header("list", "List")}</th>
              <th className="w-28 px-3 py-2">Assignees</th>
              <th className="w-32 px-3 py-2">{header("priority", "Priority")}</th>
              <th className="w-36 px-3 py-2">{header("due", "Due")}</th>
              <th className="w-24 px-3 py-2">{header("points", "Points")}</th>
              <th className="w-36 px-3 py-2">Sprint</th>
              <th className="w-40 px-3 py-2">Labels</th>
            </tr>
          </thead>
          <tbody>
            {cards.map((card) => (
              <TableRow
                key={card.id}
                card={card}
                lists={lists}
                sprints={sprints}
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
      <td className="max-w-[360px] px-3 py-2">
        <button
          type="button"
          onClick={onOpen}
          className="truncate text-left font-medium hover:underline"
        >
          {card.title}
        </button>
        {card.parent && (
          <span className="ml-2 rounded border border-border/70 px-1 py-0.5 text-[10px] text-muted-foreground">
            {card.parent.title}
          </span>
        )}
      </td>
      <td className="px-3 py-2" onClick={(event) => event.stopPropagation()}>
        <Select value={card.listId} onValueChange={onMoveToList}>
          <SelectTrigger size="sm" className="h-7 w-full text-xs">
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
      </td>
      <td className="px-3 py-2">
        {card.members.length > 0 ? (
          <span className="flex -space-x-1.5">
            {card.members.slice(0, 3).map(({ user }) => (
              <UserAvatar
                key={user.id}
                name={user.name}
                image={user.image}
                className="size-5 text-[8px] ring-2 ring-background"
              />
            ))}
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        )}
      </td>
      <td className="px-3 py-2">
        <Select value={card.priority} onValueChange={(value) => onPriority(value as BoardCard["priority"])}>
          <SelectTrigger size="sm" className="h-7 w-full text-xs">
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
      </td>
      <td className="px-3 py-2">
        <DateField
          value={card.dueAt ? new Date(card.dueAt) : null}
          onChange={onDue}
          placeholder="No date"
          ariaLabel={`Due date for ${card.title}`}
        />
      </td>
      <td className="px-3 py-2">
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
          className="h-7 w-16 text-xs tabular-nums"
          aria-label={`Story points for ${card.title}`}
          disabled={pending}
        />
      </td>
      <td className="px-3 py-2">
        <Select
          value={card.sprintId ?? "__none"}
          onValueChange={(value) => onSprint(value === "__none" ? null : value)}
        >
          <SelectTrigger size="sm" className="h-7 w-full text-xs">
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
