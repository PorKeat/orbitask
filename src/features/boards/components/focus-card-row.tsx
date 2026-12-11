import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { formatDueDate } from "@/lib/format";
import { cn } from "@/lib/utils";

type FocusCard = {
  id: string;
  title: string;
  dueAt: Date | string | null;
  board: {
    id: string;
    name: string;
    workspace: { name: string };
  };
  list: { title: string };
};

export function FocusCardRow({ card }: { card: FocusCard }) {
  const dueAt = card.dueAt ? new Date(card.dueAt) : null;
  const today = new Date();
  const dueToday = dueAt !== null && dueAt.toDateString() === today.toDateString();
  const overdue = dueAt !== null && !dueToday && dueAt.getTime() < today.getTime();

  return (
    <Link
      href={`/b/${card.board.id}?card=${card.id}`}
      className="group flex min-h-[56px] items-center gap-3 px-4 py-2.5 transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
    >
      <span
        aria-hidden="true"
        className={cn(
          "h-8 w-[3px] shrink-0 rounded-full",
          overdue
            ? "bg-destructive"
            : dueToday
              ? "bg-amber-500"
              : "bg-border",
        )}
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-foreground">
          {card.title}
        </span>
        <span className="mt-0.5 block truncate text-xs text-muted-foreground">
          {card.board.workspace.name} · {card.board.name} · {card.list.title}
        </span>
      </span>
      {dueAt ? (
        <span
          className={cn(
            "shrink-0 text-xs font-medium tabular-nums",
            overdue
              ? "text-destructive"
              : dueToday
                ? "text-amber-700 dark:text-amber-400"
                : "text-muted-foreground",
          )}
        >
          {formatDueDate(dueAt)}
        </span>
      ) : (
        <span
          className="shrink-0 text-xs text-muted-foreground"
          aria-label="No due date"
        >
          —
        </span>
      )}
      <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/40 transition-colors group-hover:text-muted-foreground" />
    </Link>
  );
}
