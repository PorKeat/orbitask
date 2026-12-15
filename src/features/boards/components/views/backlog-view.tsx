"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import {
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Flag,
  Loader2,
  MoreHorizontal,
  Plus,
  Rocket,
  Trash2,
  Undo2,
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
import { DateField } from "@/features/boards/components/date-field";
import {
  Dialog,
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
import { Textarea } from "@/components/ui/textarea";
import { UserAvatar } from "@/components/user-avatar";
import type {
  BoardCard,
  BoardSprint,
  BoardList,
} from "@/features/boards/types";
import {
  assignCardToSprint,
  completeSprint,
  createSprint,
  deleteSprint,
  startSprint,
  updateSprint,
} from "@/features/sprints/actions";
import { priorityMeta } from "@/lib/priorities";
import { cn } from "@/lib/utils";

function points(cards: BoardCard[]) {
  return cards.reduce((total, card) => total + (card.storyPoints ?? 0), 0);
}

function sprintDates(sprint: BoardSprint) {
  if (!sprint.startDate && !sprint.endDate) return "No dates";
  const start = sprint.startDate
    ? format(new Date(sprint.startDate), "MMM d")
    : "?";
  const end = sprint.endDate ? format(new Date(sprint.endDate), "MMM d") : "?";
  return `${start} – ${end}`;
}

function SprintDialog({
  boardId,
  sprint,
  open,
  onOpenChange,
}: {
  boardId: string;
  sprint: BoardSprint | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [name, setName] = useState(sprint?.name ?? "");
  const [goal, setGoal] = useState(sprint?.goal ?? "");
  const [startDate, setStartDate] = useState<Date | null>(
    sprint?.startDate ? new Date(sprint.startDate) : null,
  );
  const [endDate, setEndDate] = useState<Date | null>(
    sprint?.endDate ? new Date(sprint.endDate) : null,
  );
  const [capacity, setCapacity] = useState(
    sprint?.capacity ? String(sprint.capacity) : "",
  );
  const [retrospective, setRetrospective] = useState(
    sprint?.retrospective ?? "",
  );
  const [pending, startTransition] = useTransition();

  function submit() {
    if (!name.trim()) {
      toast.error("Give the sprint a name.");
      return;
    }
    startTransition(async () => {
      const payload = {
        name,
        goal: goal.trim() || null,
        startDate: startDate ? startDate.toISOString() : null,
        endDate: endDate ? endDate.toISOString() : null,
        capacity: capacity ? Number(capacity) : null,
        ...(sprint ? { retrospective: retrospective.trim() || null } : {}),
      };
      const result = sprint
        ? await updateSprint({ sprintId: sprint.id, ...payload })
        : await createSprint({ boardId, ...payload });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(sprint ? "Sprint updated." : "Sprint created.");
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{sprint ? "Edit sprint" : "New sprint"}</DialogTitle>
          <DialogDescription>
            A sprint is a time-boxed batch of cards from the backlog.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="sprint-name">Sprint name</Label>
            <Input
              id="sprint-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Sprint 1"
              maxLength={80}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="sprint-goal">Sprint goal</Label>
            <Textarea
              id="sprint-goal"
              value={goal}
              onChange={(event) => setGoal(event.target.value)}
              placeholder="What should this sprint achieve?"
              rows={2}
              maxLength={2000}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Start date</Label>
              <DateField
                value={startDate}
                onChange={setStartDate}
                placeholder="Start date"
                ariaLabel="Sprint start date"
              />
            </div>
            <div className="space-y-2">
              <Label>End date</Label>
              <DateField
                value={endDate}
                onChange={setEndDate}
                placeholder="End date"
                ariaLabel="Sprint end date"
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="sprint-capacity">Capacity · optional</Label>
            <Input
              id="sprint-capacity"
              type="number"
              min={0}
              value={capacity}
              onChange={(event) => setCapacity(event.target.value)}
              placeholder="Story points or hours"
            />
          </div>
          {sprint && (
            <div className="space-y-2">
              <Label htmlFor="sprint-retrospective">Retrospective</Label>
              <Textarea
                id="sprint-retrospective"
                value={retrospective}
                onChange={(event) => setRetrospective(event.target.value)}
                placeholder="What went well? What should we change?"
                rows={4}
                maxLength={20000}
              />
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending && <Loader2 className="size-4 animate-spin" />}
            {sprint ? "Save sprint" : "Create sprint"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CardRow({
  card,
  canEdit,
  onOpen,
  sprints,
  currentSprintId,
}: {
  card: BoardCard;
  canEdit: boolean;
  onOpen: () => void;
  sprints: BoardSprint[];
  currentSprintId: string | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function moveTo(sprintId: string | null) {
    startTransition(async () => {
      const result = await assignCardToSprint({ cardId: card.id, sprintId });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      router.refresh();
    });
  }

  const priority = priorityMeta(card.priority);

  return (
    <div className="flex items-center gap-2 border-b border-border/60 px-3 py-2.5 last:border-b-0" data-backlog-row>
      <button
        type="button"
        onClick={onOpen}
        className="flex min-w-0 flex-1 items-center gap-2 text-left"
      >
        <span
          className={cn(
            "size-1.5 shrink-0 rounded-full",
            card.priority === "NONE" ? "bg-muted-foreground/30" : priority.dot,
          )}
          title={priority.label}
        />
        <span className="truncate text-sm font-medium">{card.title}</span>
        {card.completed && (
          <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600" />
        )}
        {card.storyPoints !== null && (
          <span className="shrink-0 rounded border border-border/70 px-1.5 py-0.5 text-[11px] tabular-nums text-muted-foreground">
            {card.storyPoints} pts
          </span>
        )}
        {card.dueAt && (
          <span className="hidden shrink-0 items-center gap-1 text-[11px] text-muted-foreground sm:inline-flex">
            <CalendarDays className="size-3" />
            {format(new Date(card.dueAt), "MMM d")}
          </span>
        )}
        {card.members.length > 0 && (
          <span className="ml-auto hidden shrink-0 -space-x-1.5 sm:flex">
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
        )}
      </button>
      {canEdit && (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={`Move ${card.title}`}
            disabled={pending}
          >
            {pending ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <MoreHorizontal className="size-3.5" />
            )}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel>Move to sprint</DropdownMenuLabel>
          <DropdownMenuItem
            disabled={!currentSprintId}
            onSelect={() => moveTo(null)}
          >
            <Undo2 className="size-4" />
            Backlog
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {sprints
            .filter((sprint) => sprint.status !== "COMPLETED")
            .map((sprint) => (
              <DropdownMenuItem
                key={sprint.id}
                disabled={sprint.id === currentSprintId}
                onSelect={() => moveTo(sprint.id)}
              >
                <Rocket className="size-4" />
                <span className="truncate">{sprint.name}</span>
              </DropdownMenuItem>
            ))}
        </DropdownMenuContent>
      </DropdownMenu>
      )}
    </div>
  );
}

function SprintSection({
  sprint,
  cards,
  sprints,
  canEdit,
  canManage,
  onOpenCard,
  onEdit,
}: {
  sprint: BoardSprint;
  cards: BoardCard[];
  sprints: BoardSprint[];
  canEdit: boolean;
  canManage: boolean;
  onOpenCard: (cardId: string) => void;
  onEdit: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [completeOpen, setCompleteOpen] = useState(false);
  const [destination, setDestination] = useState("backlog");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const done = cards.filter((card) => card.completed).length;

  function start() {
    startTransition(async () => {
      const result = await startSprint(sprint.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Sprint started.");
      router.refresh();
    });
  }

  function complete() {
    startTransition(async () => {
      const result = await completeSprint({
        sprintId: sprint.id,
        moveToSprintId: destination === "backlog" ? null : destination,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(
        result.data.moved > 0
          ? `Sprint completed. ${result.data.moved} unfinished cards moved.`
          : "Sprint completed.",
      );
      setCompleteOpen(false);
      router.refresh();
    });
  }

  function remove() {
    startTransition(async () => {
      const result = await deleteSprint(sprint.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Sprint deleted.");
      setDeleteOpen(false);
      router.refresh();
    });
  }

  return (
    <section className="overflow-hidden rounded-xl border border-border/70 bg-card">
      <div className="flex flex-wrap items-start gap-3 border-b border-border/60 bg-muted/20 px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-sm font-semibold">{sprint.name}</h2>
            <span
              className={cn(
                "rounded-full border px-1.5 py-0.5 text-[11px] font-medium",
                sprint.status === "ACTIVE"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : sprint.status === "COMPLETED"
                    ? "border-border bg-muted text-muted-foreground"
                    : "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300",
              )}
            >
              {sprint.status.toLowerCase()}
            </span>
            <span className="text-[11px] text-muted-foreground">
              {sprintDates(sprint)}
            </span>
          </div>
          {sprint.goal && (
            <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
              {sprint.goal}
            </p>
          )}
          <p className="mt-1 text-[11px] text-muted-foreground">
            {cards.length} {cards.length === 1 ? "card" : "cards"} ·{" "}
            {points(cards)} pts · {done} done
            {sprint.capacity ? ` · capacity ${sprint.capacity}` : ""}
          </p>
        </div>
        {canManage && (
          <div className="flex items-center gap-1.5">
            {sprint.status === "PLANNED" && (
              <Button size="sm" onClick={start} disabled={pending}>
                {pending ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Rocket className="size-3.5" />
                )}
                Start
              </Button>
            )}
            {sprint.status === "ACTIVE" && (
              <Button size="sm" onClick={() => setCompleteOpen(true)}>
                Complete sprint
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Edit ${sprint.name}`}
              onClick={onEdit}
            >
              <ChevronDown className="size-3.5 rotate-90" />
            </Button>
            {sprint.status !== "ACTIVE" && (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Delete ${sprint.name}`}
                onClick={() => setDeleteOpen(true)}
              >
                <Trash2 className="size-3.5 text-muted-foreground" />
              </Button>
            )}
          </div>
        )}
      </div>
      {cards.length === 0 ? (
        <p className="px-4 py-5 text-center text-xs text-muted-foreground">
          No cards in this sprint yet.
        </p>
      ) : (
        <div>
          {cards.map((card) => (
            <CardRow
              key={card.id}
              card={card}
              canEdit={canEdit}
              onOpen={() => onOpenCard(card.id)}
              sprints={sprints}
              currentSprintId={sprint.id}
            />
          ))}
        </div>
      )}

      <AlertDialog open={completeOpen} onOpenChange={setCompleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Complete “{sprint.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              Completed cards stay in the sprint. Move unfinished cards to the
              backlog or another sprint.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2">
            <Label htmlFor="sprint-destination">
              Move unfinished cards to
            </Label>
            <Select value={destination} onValueChange={setDestination}>
              <SelectTrigger id="sprint-destination" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="backlog">Backlog</SelectItem>
                {sprints
                  .filter(
                    (entry) =>
                      entry.id !== sprint.id &&
                      entry.status !== "COMPLETED",
                  )
                  .map((entry) => (
                    <SelectItem key={entry.id} value={entry.id}>
                      {entry.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={(event) => {
                event.preventDefault();
                complete();
              }}
            >
              {pending && <Loader2 className="size-4 animate-spin" />}
              Complete sprint
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{sprint.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              The sprint is removed. Its cards return to the backlog.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={(event) => {
                event.preventDefault();
                remove();
              }}
            >
              {pending && <Loader2 className="size-4 animate-spin" />}
              Delete sprint
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

export function BacklogView({
  boardId,
  lists,
  sprints,
  canEdit,
  canManage,
  onOpenCard,
}: {
  boardId: string;
  lists: BoardList[];
  sprints: BoardSprint[];
  canEdit: boolean;
  canManage: boolean;
  onOpenCard: (cardId: string) => void;
}) {
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<BoardSprint | null>(null);
  const allCards = useMemo(() => lists.flatMap((list) => list.cards), [lists]);
  const backlog = allCards.filter((card) => !card.sprintId);
  const ordered = [...sprints].sort((a, b) => {
    const weight = { ACTIVE: 0, PLANNED: 1, COMPLETED: 2 } as const;
    return weight[a.status] - weight[b.status];
  });

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-muted/15">
      <div className="mx-auto w-full max-w-4xl space-y-4 px-3 py-4 sm:px-5">
        <div className="flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold tracking-tight">Backlog</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Rank upcoming work and pull it into time-boxed sprints.
            </p>
          </div>
          {canManage && (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="size-4" />
              New sprint
            </Button>
          )}
        </div>

        {ordered.map((sprint) => (
          <SprintSection
            key={sprint.id}
            sprint={sprint}
            cards={allCards.filter((card) => card.sprintId === sprint.id)}
            sprints={ordered}
            canEdit={canEdit}
            canManage={canManage}
            onOpenCard={onOpenCard}
            onEdit={() => setEditing(sprint)}
          />
        ))}

        <section className="overflow-hidden rounded-xl border border-border/70 bg-card">
          <div className="flex items-center gap-2 border-b border-border/60 px-4 py-3">
            <Flag className="size-4 text-muted-foreground" />
            <h2 className="text-sm font-semibold">Product backlog</h2>
            <span className="ml-auto text-[11px] text-muted-foreground">
              {backlog.length} cards · {points(backlog)} pts
            </span>
          </div>
          {backlog.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">
              Every card is scheduled. Add cards to see them here.
            </p>
          ) : (
            <div>
              {backlog.map((card) => (
                <CardRow
                  key={card.id}
                  card={card}
                  canEdit={canEdit}
                  onOpen={() => onOpenCard(card.id)}
                  sprints={ordered}
                  currentSprintId={null}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      <SprintDialog
        boardId={boardId}
        sprint={null}
        open={createOpen}
        onOpenChange={setCreateOpen}
      />
      <SprintDialog
        boardId={boardId}
        sprint={editing}
        open={Boolean(editing)}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
      />
    </div>
  );
}
