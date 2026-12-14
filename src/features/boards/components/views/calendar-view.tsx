"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  addDays,
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { ChevronDown, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/user-avatar";
import type { BoardCard, BoardList } from "@/features/boards/types";
import { updateCard } from "@/features/cards/actions";
import { priorityMeta } from "@/lib/priorities";
import { cn } from "@/lib/utils";

function dayKey(date: Date) {
  return format(date, "yyyy-MM-dd");
}

function CalendarCard({
  card,
  onOpen,
  overlay = false,
}: {
  card: BoardCard;
  onOpen?: () => void;
  overlay?: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({ id: card.id, data: { cardId: card.id } });
  const priority = priorityMeta(card.priority);

  return (
    <button
      ref={overlay ? undefined : setNodeRef}
      type="button"
      onClick={onOpen}
      {...attributes}
      {...listeners}
      style={
        transform
          ? {
              transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
            }
          : undefined
      }
      className={cn(
        "block w-full rounded-md border border-border/70 bg-background px-1.5 py-1 text-left text-[11px] shadow-sm transition-colors hover:border-foreground/25 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        isDragging && "opacity-40",
        overlay && "cursor-grabbing",
      )}
    >
      <span className="flex items-center gap-1">
        <span className={cn("size-1.5 shrink-0 rounded-full", priority.dot)} />
        <span className="truncate font-medium">{card.title}</span>
      </span>
      {card.members.length > 0 && (
        <span className="mt-1 flex -space-x-1">
          {card.members.slice(0, 2).map(({ user }) => (
            <UserAvatar
              key={user.id}
              name={user.name}
              image={user.image}
              size="xs"
              textClassName="text-[7px]"
              className="size-3.5 ring-1 ring-background"
            />
          ))}
        </span>
      )}
    </button>
  );
}

function CalendarDay({
  date,
  cards,
  currentMonth,
  onOpen,
}: {
  date: Date;
  cards: BoardCard[];
  currentMonth: Date;
  onOpen: (cardId: string) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: dayKey(date) });
  const today = format(new Date(), "yyyy-MM-dd") === dayKey(date);

  return (
    <div
      ref={setNodeRef}
      data-calendar-day={dayKey(date)}
      className={cn(
        "flex min-h-0 flex-col overflow-hidden border-r border-b border-border/60 p-1.5",
        !isSameMonth(date, currentMonth) && "bg-muted/20",
        isOver && "bg-brand/10 ring-2 ring-brand/40 ring-inset",
      )}
    >
      <div className="mb-1 flex shrink-0 items-center justify-between">
        <span
          className={cn(
            "grid size-5 place-items-center rounded-full text-[11px] font-medium",
            today && "bg-brand text-white",
            !isSameMonth(date, currentMonth) && "text-muted-foreground/50",
          )}
        >
          {format(date, "d")}
        </span>
        {cards.length > 3 && (
          <span className="text-[10px] text-muted-foreground">
            {cards.length}
          </span>
        )}
      </div>
      <div className="min-h-0 flex-1 space-y-1 overflow-y-auto">
        {cards.slice(0, 4).map((card) => (
          <CalendarCard
            key={card.id}
            card={card}
            onOpen={() => onOpen(card.id)}
          />
        ))}
        {cards.length > 4 && (
          <span className="block px-1 text-[10px] text-muted-foreground">
            +{cards.length - 4} more
          </span>
        )}
      </div>
    </div>
  );
}

export function CalendarView({
  lists,
  onOpenCard,
}: {
  lists: BoardList[];
  onOpenCard: (cardId: string) => void;
}) {
  const router = useRouter();
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [activeCard, setActiveCard] = useState<BoardCard | null>(null);
  const [undatedOpen, setUndatedOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const cards = useMemo(() => lists.flatMap((list) => list.cards), [lists]);

  const days = useMemo(
    () =>
      eachDayOfInterval({
        start: startOfWeek(startOfMonth(month), { weekStartsOn: 1 }),
        end: endOfWeek(endOfMonth(month), { weekStartsOn: 1 }),
      }),
    [month],
  );

  const byDay = useMemo(() => {
    const map = new Map<string, BoardCard[]>();
    for (const card of cards) {
      if (!card.dueAt) continue;
      const key = dayKey(new Date(card.dueAt));
      map.set(key, [...(map.get(key) ?? []), card]);
    }
    return map;
  }, [cards]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  function onDragStart(event: DragStartEvent) {
    setActiveCard(cards.find((card) => card.id === event.active.id) ?? null);
  }

  function onDragEnd(event: DragEndEvent) {
    const card = activeCard;
    setActiveCard(null);
    if (!card || !event.over) return;
    const target = new Date(`${String(event.over.id)}T17:00:00`);
    if (Number.isNaN(target.getTime())) return;
    startTransition(async () => {
      const result = await updateCard({
        cardId: card.id,
        dueAt: target.toISOString(),
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      router.refresh();
    });
  }

  const undated = cards.filter((card) => !card.dueAt);

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-transparent">
      <div className="flex flex-wrap items-center gap-2 border-b border-border/70 px-3 py-2.5 sm:px-4">
        <Button
          variant="outline"
          size="icon-sm"
          aria-label="Previous month"
          onClick={() => setMonth((current) => subMonths(current, 1))}
        >
          <ChevronLeft className="size-4" />
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setMonth(startOfMonth(new Date()))}
        >
          Today
        </Button>
        <Button
          variant="outline"
          size="icon-sm"
          aria-label="Next month"
          onClick={() => setMonth((current) => addMonths(current, 1))}
        >
          <ChevronRight className="size-4" />
        </Button>
        <h2 className="ml-1 text-sm font-semibold">
          {format(month, "MMMM yyyy")}
        </h2>
        {pending && <Loader2 className="size-3.5 animate-spin text-muted-foreground" />}
        <span className="ml-auto text-[11px] text-muted-foreground">
          Drag a card to another day to reschedule
        </span>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <div className="flex h-full min-h-[560px] min-w-[760px] flex-col">
          <div className="grid shrink-0 grid-cols-7 border-b border-border/70 bg-muted/40">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
              <div
                key={day}
                className="px-2 py-1.5 text-xs font-medium text-muted-foreground"
              >
                {day}
              </div>
            ))}
          </div>
          <DndContext
            id="calendar-dnd"
            sensors={sensors}
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
            onDragCancel={() => setActiveCard(null)}
          >
            <div className="grid min-h-0 flex-1 auto-rows-fr grid-cols-7">
              {days.map((date) => (
                <CalendarDay
                  key={dayKey(date)}
                  date={date}
                  currentMonth={month}
                  cards={byDay.get(dayKey(date)) ?? []}
                  onOpen={onOpenCard}
                />
              ))}
            </div>
            <DragOverlay dropAnimation={null}>
              {activeCard ? (
                <div className="w-40">
                  <CalendarCard card={activeCard} overlay />
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        </div>
      </div>

      {undated.length > 0 && (
        <div className="shrink-0 border-t border-border/70 bg-muted/20">
          <button
            type="button"
            aria-expanded={undatedOpen}
            onClick={() => setUndatedOpen((value) => !value)}
            className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <span className="flex items-center gap-2">
              No due date
              <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] tabular-nums">
                {undated.length}
              </span>
            </span>
            <ChevronDown
              className={cn(
                "size-3.5 transition-transform duration-150",
                undatedOpen && "rotate-180",
              )}
            />
          </button>
          {undatedOpen && (
            <div className="max-h-28 overflow-y-auto px-3 pb-2">
              <div className="flex flex-wrap gap-1.5">
                {undated.map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => onOpenCard(card.id)}
                    className="max-w-[320px] truncate rounded-full border border-border/70 bg-background px-2 py-1 text-[11px] hover:border-foreground/25"
                    title={card.title}
                  >
                    {card.title}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
