"use client";

import { useMemo, useState } from "react";
import {
  addDays,
  addWeeks,
  differenceInCalendarDays,
  endOfWeek,
  format,
  isSameDay,
  startOfWeek,
} from "date-fns";
import {
  ChevronLeft,
  ChevronRight,
  Diamond,
  Link2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import type {
  BoardCard,
  BoardList,
  BoardMilestone,
} from "@/features/boards/types";
import { priorityMeta } from "@/lib/priorities";
import { cn } from "@/lib/utils";

const DAY_WIDTH = 28;

function cardRange(card: BoardCard) {
  const start = card.startDate
    ? new Date(card.startDate)
    : card.dueAt
      ? new Date(card.dueAt)
      : null;
  if (!start) return null;
  const end = card.dueAt ? new Date(card.dueAt) : start;
  return end < start ? { start: end, end: start } : { start, end };
}

export function TimelineView({
  lists,
  milestones,
  onOpenCard,
}: {
  lists: BoardList[];
  milestones: BoardMilestone[];
  onOpenCard: (cardId: string) => void;
}) {
  const [anchor, setAnchor] = useState(() => startOfWeek(new Date(), { weekStartsOn: 1 }));
  const cards = useMemo(() => lists.flatMap((list) => list.cards), [lists]);

  const rangeStart = useMemo(
    () => startOfWeek(anchor, { weekStartsOn: 1 }),
    [anchor],
  );
  const rangeEnd = useMemo(
    () => endOfWeek(addWeeks(rangeStart, 7), { weekStartsOn: 1 }),
    [rangeStart],
  );
  const totalDays = differenceInCalendarDays(rangeEnd, rangeStart) + 1;
  const days = useMemo(
    () =>
      Array.from({ length: totalDays }, (_, index) =>
        addDays(rangeStart, index),
      ),
    [rangeStart, totalDays],
  );

  const scheduled = cards
    .map((card) => ({ card, range: cardRange(card) }))
    .filter(
      (entry): entry is { card: BoardCard; range: { start: Date; end: Date } } =>
        Boolean(entry.range),
    )
    .sort((a, b) => a.range.start.getTime() - b.range.start.getTime());
  const unscheduled = cards.filter((card) => !cardRange(card));

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-background">
      <div className="flex flex-wrap items-center gap-2 border-b border-border/70 px-3 py-2.5 sm:px-4">
        <Button
          variant="outline"
          size="icon-sm"
          aria-label="Previous timeline period"
          onClick={() => setAnchor((current) => addWeeks(current, -4))}
        >
          <ChevronLeft className="size-4" />
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setAnchor(startOfWeek(new Date(), { weekStartsOn: 1 }))}
        >
          Today
        </Button>
        <Button
          variant="outline"
          size="icon-sm"
          aria-label="Next timeline period"
          onClick={() => setAnchor((current) => addWeeks(current, 4))}
        >
          <ChevronRight className="size-4" />
        </Button>
        <span className="ml-1 text-xs text-muted-foreground">
          {format(rangeStart, "MMM d")} – {format(rangeEnd, "MMM d, yyyy")}
        </span>
        <span className="ml-auto text-[11px] text-muted-foreground">
          {scheduled.length} scheduled · {unscheduled.length} unscheduled
        </span>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <div
          className="relative"
          style={{ width: 220 + totalDays * DAY_WIDTH }}
        >
          <div className="sticky top-0 z-10 flex border-b border-border/70 bg-muted/60 backdrop-blur-sm">
            <div className="w-[220px] shrink-0 border-r border-border/60 px-3 py-2 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              Card
            </div>
            <div className="flex">
              {days.map((day) => (
                <div
                  key={day.toISOString()}
                  className={cn(
                    "shrink-0 border-r border-border/40 py-1 text-center text-[10px] text-muted-foreground",
                    day.getDay() === 1 && "bg-muted/50",
                    isSameDay(day, new Date()) && "bg-brand/10 text-foreground",
                  )}
                  style={{ width: DAY_WIDTH }}
                >
                  {day.getDate()}
                </div>
              ))}
            </div>
          </div>

          <div className="relative">
            {milestones.map((milestone) => {
              const offset = differenceInCalendarDays(
                new Date(milestone.date),
                rangeStart,
              );
              if (offset < 0 || offset > totalDays) return null;
              return (
                <div
                  key={milestone.id}
                  className="pointer-events-none absolute top-0 bottom-0 z-0 border-l border-dashed border-amber-500/60"
                  style={{ left: 220 + offset * DAY_WIDTH }}
                >
                  <span className="absolute top-1 left-1 flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] whitespace-nowrap text-amber-700 dark:text-amber-300">
                    <Diamond className="size-2.5" />
                    {milestone.name}
                  </span>
                </div>
              );
            })}

            {scheduled.map(({ card, range }) => {
              const clippedStart = range.start < rangeStart ? rangeStart : range.start;
              const clippedEnd = range.end > rangeEnd ? rangeEnd : range.end;
              const startOffset = differenceInCalendarDays(clippedStart, rangeStart);
              const span = differenceInCalendarDays(clippedEnd, clippedStart) + 1;
              const priority = priorityMeta(card.priority);
              return (
                <div
                  key={card.id}
                  className="flex h-9 border-b border-border/50 hover:bg-muted/20"
                >
                  <button
                    type="button"
                    onClick={() => onOpenCard(card.id)}
                    className="flex w-[220px] shrink-0 items-center gap-1.5 border-r border-border/60 px-3 text-left text-xs"
                  >
                    <span className={cn("size-1.5 shrink-0 rounded-full", priority.dot)} />
                    <span className="truncate font-medium">{card.title}</span>
                  </button>
                  <div className="relative flex-1">
                    <button
                      type="button"
                      onClick={() => onOpenCard(card.id)}
                      className={cn(
                        "absolute top-1.5 flex h-5 items-center gap-1 overflow-hidden rounded px-1.5 text-[10px] font-medium text-white shadow-sm transition-opacity hover:opacity-90",
                        card.completed
                          ? "bg-emerald-600"
                          : "bg-brand",
                      )}
                      style={{
                        left: startOffset * DAY_WIDTH + 2,
                        width: Math.max(span * DAY_WIDTH - 4, 20),
                      }}
                      title={`${card.title} · ${format(range.start, "MMM d")} – ${format(range.end, "MMM d")}`}
                    >
                      {card.storyPoints !== null && (
                        <span className="shrink-0 tabular-nums">
                          {card.storyPoints}
                        </span>
                      )}
                      <span className="truncate">{card.title}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {scheduled.length === 0 && (
          <p className="px-4 py-12 text-center text-sm text-muted-foreground">
            No cards have start or due dates yet.
          </p>
        )}

        {unscheduled.length > 0 && (
          <div className="border-t border-border/70 bg-muted/20 px-3 py-3">
            <p className="mb-2 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              Unscheduled
            </p>
            <div className="flex flex-wrap gap-1.5">
              {unscheduled.map((card) => (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => onOpenCard(card.id)}
                  className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-background px-2 py-1 text-[11px] hover:border-foreground/25"
                >
                  <Link2 className="size-2.5 text-muted-foreground" />
                  {card.title}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
