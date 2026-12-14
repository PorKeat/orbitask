"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  eachDayOfInterval,
  endOfDay,
  format,
  formatDistanceToNow,
  startOfDay,
} from "date-fns";
import {
  Activity,
  CalendarDays,
  CheckCircle2,
  CircleAlert,
  Diamond,
  Loader2,
  Plus,
  TrendingUp,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";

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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { UserAvatar } from "@/components/user-avatar";
import type {
  BoardCard,
  BoardList,
  BoardMilestone,
  BoardSprint,
} from "@/features/boards/types";
import {
  createMilestone,
  deleteMilestone,
} from "@/features/boards/actions";
import { methodologyProfile } from "@/lib/methodology";
import { cn } from "@/lib/utils";

type BoardActivity = {
  id: string;
  summary: string;
  createdAt: string | Date;
  actor: { id: string; name: string | null; image: string | null } | null;
};

function points(cards: BoardCard[]) {
  return cards.reduce((total, card) => total + (card.storyPoints ?? 0), 0);
}

function weightedPoints(cards: BoardCard[]) {
  const sum = points(cards);
  return sum > 0 ? sum : cards.length;
}

function Stat({
  label,
  value,
  detail,
  tone = "default",
}: {
  label: string;
  value: number | string;
  detail?: string;
  tone?: "default" | "danger" | "success";
}) {
  return (
    <div className="rounded-xl border border-border/70 bg-card p-4">
      <p className="text-xs font-medium text-muted-foreground">
        {label}
      </p>
      <p
        className={cn(
          "mt-1 text-2xl font-semibold tabular-nums",
          tone === "danger" && "text-rose-600 dark:text-rose-400",
          tone === "success" && "text-emerald-600 dark:text-emerald-400",
        )}
      >
        {value}
      </p>
      {detail && <p className="mt-0.5 text-xs text-muted-foreground">{detail}</p>}
    </div>
  );
}

function MilestoneDialog({
  boardId,
  open,
  onOpenChange,
}: {
  boardId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [date, setDate] = useState<Date | null>(null);
  const [pending, startTransition] = useTransition();

  function submit() {
    if (!name.trim() || !date) {
      toast.error("Add a milestone name and date.");
      return;
    }
    startTransition(async () => {
      const result = await createMilestone({
        boardId,
        name,
        date: date.toISOString(),
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Milestone added.");
      setName("");
      setDate(null);
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New milestone</DialogTitle>
          <DialogDescription>
            Milestones appear on the timeline and dashboard.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="milestone-name">Name</Label>
            <Input
              id="milestone-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Beta release"
              maxLength={120}
            />
          </div>
          <div className="space-y-2">
            <Label>Date</Label>
            <DateField
              value={date}
              onChange={setDate}
              placeholder="Milestone date"
              ariaLabel="Milestone date"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending && <Loader2 className="size-4 animate-spin" />}
            Add milestone
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function DashboardView({
  boardId,
  lists,
  sprints,
  milestones,
  activity,
  methodology,
  canManage,
  onOpenCard,
}: {
  boardId: string;
  lists: BoardList[];
  sprints: BoardSprint[];
  milestones: BoardMilestone[];
  activity: BoardActivity[];
  methodology: string;
  canManage: boolean;
  onOpenCard: (cardId: string) => void;
}) {
  const router = useRouter();
  const profile = methodologyProfile(methodology);
  const showFlow = !profile.features.sprints && profile.features.wipLimits;
  const [milestoneOpen, setMilestoneOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [now, setNow] = useState(0);

  useEffect(() => setNow(Date.now()), []);
  const cards = useMemo(() => lists.flatMap((list) => list.cards), [lists]);
  const members = useMemo(() => {
    const map = new Map<
      string,
      { id: string; name: string | null; image: string | null }
    >();
    for (const card of cards) {
      for (const member of card.members) {
        map.set(member.user.id, member.user);
      }
    }
    return [...map.values()];
  }, [cards]);

  const open = cards.filter((card) => !card.completed);
  const done = cards.filter((card) => card.completed);
  const overdue = now
    ? open.filter(
        (card) => card.dueAt && new Date(card.dueAt).getTime() < now,
      )
    : [];
  const unassigned = open.filter((card) => card.members.length === 0);
  const activeSprint = sprints.find((sprint) => sprint.status === "ACTIVE");
  const sprintCards = activeSprint
    ? cards.filter((card) => card.sprintId === activeSprint.id)
    : [];
  const sprintDone = sprintCards.filter((card) => card.completed);
  const totalPoints = weightedPoints(sprintCards);
  const completedPoints = weightedPoints(sprintDone);

  const burndown = useMemo(() => {
    if (!activeSprint) return [];
    const start = activeSprint.startDate
      ? startOfDay(new Date(activeSprint.startDate))
      : startOfDay(new Date());
    const end = activeSprint.endDate
      ? endOfDay(new Date(activeSprint.endDate))
      : endOfDay(new Date(start.getTime() + 13 * 24 * 60 * 60 * 1000));
    const days = eachDayOfInterval({ start, end }).slice(0, 60);
    return days.map((day) => {
      const endOfThatDay = endOfDay(day).getTime();
      const burned = sprintCards
        .filter(
          (card) =>
            card.completed &&
            new Date(card.completedAt ?? card.updatedAt).getTime() <=
              endOfThatDay,
        )
        .reduce(
          (total, card) =>
            total + (card.storyPoints ?? (totalPoints === sprintCards.length ? 1 : 0)),
          0,
        );
      return {
        label: format(day, "MMM d"),
        remaining: Math.max(0, totalPoints - burned),
      };
    });
  }, [activeSprint, sprintCards, totalPoints]);

  const completedSprints = [...sprints]
    .filter((sprint) => sprint.status === "COMPLETED")
    .sort(
      (a, b) =>
        new Date(a.endDate ?? a.createdAt).getTime() -
        new Date(b.endDate ?? b.createdAt).getTime(),
    )
    .slice(-6);
  const velocity = completedSprints.map((sprint) => {
    const sprintDoneCards = cards.filter(
      (card) => card.sprintId === sprint.id && card.completed,
    );
    return {
      name: sprint.name,
      points: weightedPoints(sprintDoneCards),
    };
  });
  const maxVelocity = Math.max(1, ...velocity.map((entry) => entry.points));
  const maxBurndown = Math.max(1, ...burndown.map((entry) => entry.remaining));

  const completedLast7 = now
    ? cards.filter(
        (card) =>
          card.completedAt &&
          new Date(card.completedAt).getTime() >= now - 7 * 86_400_000,
      ).length
    : 0;
  const averageOpenAge =
    now && open.length > 0
      ? Math.max(
          0,
          Math.round(
            open.reduce(
              (total, card) =>
                total + (now - new Date(card.createdAt).getTime()),
              0,
            ) /
              open.length /
              86_400_000,
          ),
        )
      : 0;
  const wipLists = lists.filter(
    (list) => list.wipLimit !== null && list.wipLimit > 0,
  );

  const workload = members
    .map((member) => ({
      member,
      cards: open.filter((card) =>
        card.members.some((entry) => entry.user.id === member.id),
      ),
    }))
    .sort((a, b) => b.cards.length - a.cards.length);
  const maxWorkload = Math.max(1, ...workload.map((entry) => entry.cards.length));

  function removeMilestone(id: string) {
    startTransition(async () => {
      const result = await deleteMilestone(id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Milestone removed.");
      router.refresh();
    });
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-transparent">
      <div className="space-y-4 px-3 py-4 sm:px-5">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat
            label="Open"
            value={open.length}
            detail={`${done.length} completed`}
          />
          <Stat
            label="Overdue"
            value={overdue.length}
            detail="Needs attention"
            tone={overdue.length > 0 ? "danger" : "default"}
          />
          <Stat
            label="Unassigned"
            value={unassigned.length}
            detail="No owner"
          />
          <Stat
            label="Open points"
            value={points(open)}
            detail={`${cards.length} total cards`}
          />
        </div>

        {showFlow && (
          <section className="rounded-xl border border-border/70 bg-card p-4">
            <div className="flex items-center gap-2">
              <Activity className="size-4 text-muted-foreground" />
              <h2 className="text-sm font-semibold">Flow</h2>
              <span className="ml-auto text-[11px] text-muted-foreground">
                Continuous delivery
              </span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div>
                <p className="text-xs text-muted-foreground">
                  Throughput · 7 days
                </p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">
                  {completedLast7}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">
                  Avg open age
                </p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">
                  {averageOpenAge}d
                </p>
              </div>
            </div>
            {wipLists.length > 0 && (
              <div className="mt-4 space-y-2">
                {wipLists.map((list) => {
                  const limit = list.wipLimit ?? 1;
                  const full = list.cards.length >= limit;
                  return (
                    <div
                      key={list.id}
                      className="flex items-center gap-2 text-xs"
                    >
                      <span className="w-28 truncate text-muted-foreground">
                        {list.title}
                      </span>
                      <span
                        className={cn(
                          "w-12 text-right tabular-nums",
                          full
                            ? "font-medium text-amber-600 dark:text-amber-400"
                            : "text-muted-foreground",
                        )}
                      >
                        {list.cards.length}/{list.wipLimit}
                      </span>
                      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                        <span
                          className={cn(
                            "block h-full rounded-full",
                            full ? "bg-amber-500" : "bg-brand",
                          )}
                          style={{
                            width: `${Math.min(100, (list.cards.length / limit) * 100)}%`,
                          }}
                        />
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {profile.features.sprints && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-xl border border-border/70 bg-card p-4">
            <div className="flex items-center gap-2">
              <TrendingUp className="size-4 text-muted-foreground" />
              <h2 className="text-sm font-semibold">Sprint burndown</h2>
            </div>
            {activeSprint ? (
              <>
                <p className="mt-1 text-xs text-muted-foreground">
                  {activeSprint.name} · {completedPoints}/{totalPoints} points
                  done
                </p>
                {burndown.length > 1 ? (
                  <svg
                    viewBox={`0 0 ${burndown.length * 40} 120`}
                    className="mt-3 h-32 w-full overflow-visible"
                    role="img"
                    aria-label="Sprint burndown chart"
                  >
                    <line
                      x1="0"
                      y1="110"
                      x2={burndown.length * 40}
                      y2="110"
                      stroke="currentColor"
                      className="text-border"
                    />
                    {burndown.map((entry, index) => {
                      const x = index * 40 + 20;
                      const y = 106 - (entry.remaining / maxBurndown) * 92;
                      return (
                        <g key={entry.label}>
                          <circle cx={x} cy={y} r="3" className="fill-brand" />
                          {index > 0 && (
                            <line
                              x1={(index - 1) * 40 + 20}
                              y1={
                                106 -
                                (burndown[index - 1].remaining / maxBurndown) *
                                  92
                              }
                              x2={x}
                              y2={y}
                              className="stroke-brand"
                              strokeWidth="2"
                            />
                          )}
                          {index % 3 === 0 && (
                            <text
                              x={x}
                              y="119"
                              textAnchor="middle"
                              className="fill-muted-foreground text-[8px]"
                            >
                              {entry.label}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </svg>
                ) : (
                  <p className="mt-6 text-sm text-muted-foreground">
                    Start the sprint to see the burndown.
                  </p>
                )}
              </>
            ) : (
              <p className="mt-6 text-sm text-muted-foreground">
                No active sprint. Start one from the Backlog view.
              </p>
            )}
          </section>

          <section className="rounded-xl border border-border/70 bg-card p-4">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="size-4 text-muted-foreground" />
              <h2 className="text-sm font-semibold">Velocity</h2>
            </div>
            {velocity.length > 0 ? (
              <div className="mt-4 flex h-32 items-end gap-3">
                {velocity.map((entry) => (
                  <div key={entry.name} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                    <span className="text-[11px] tabular-nums text-muted-foreground">
                      {entry.points}
                    </span>
                    <div
                      className="w-full rounded-t bg-brand/80"
                      style={{
                        height: `${Math.max(
                          4,
                          (entry.points / maxVelocity) * 90,
                        )}px`,
                      }}
                    />
                    <span className="w-full truncate text-center text-[10px] text-muted-foreground">
                      {entry.name}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-6 text-sm text-muted-foreground">
                Complete a sprint to build velocity history.
              </p>
            )}
          </section>
        </div>
        )}

        <div
          className={cn(
            "grid gap-4",
            profile.features.milestones && "lg:grid-cols-2",
          )}
        >
          <section className="rounded-xl border border-border/70 bg-card p-4">
            <div className="flex items-center gap-2">
              <Users className="size-4 text-muted-foreground" />
              <h2 className="text-sm font-semibold">Workload</h2>
            </div>
            {workload.length === 0 ? (
              <p className="mt-4 text-sm text-muted-foreground">
                Assign cards to see workload.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {workload.map((entry) => (
                  <li key={entry.member.id} className="flex items-center gap-2">
                    <UserAvatar
                      name={entry.member.name}
                      image={entry.member.image}
                      size="sm"
                    />
                    <span className="w-28 truncate text-xs">
                      {entry.member.name ?? "Member"}
                    </span>
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                      <span
                        className="block h-full rounded-full bg-brand"
                        style={{
                          width: `${(entry.cards.length / maxWorkload) * 100}%`,
                        }}
                      />
                    </span>
                    <span className="w-6 text-right text-[11px] tabular-nums text-muted-foreground">
                      {entry.cards.length}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {profile.features.milestones && (
          <section className="rounded-xl border border-border/70 bg-card p-4">
            <div className="flex items-center gap-2">
              <Diamond className="size-4 text-muted-foreground" />
              <h2 className="text-sm font-semibold">Milestones</h2>
              {canManage && (
                <Button
                  variant="ghost"
                  size="xs"
                  className="ml-auto gap-1"
                  onClick={() => setMilestoneOpen(true)}
                >
                  <Plus className="size-3" />
                  Add
                </Button>
              )}
            </div>
            {milestones.length === 0 ? (
              <p className="mt-4 text-sm text-muted-foreground">
                Add milestones to mark releases and checkpoints.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {milestones.map((milestone) => {
                  const linked = cards.filter(
                    (card) => card.milestoneId === milestone.id,
                  );
                  const linkedDone = linked.filter(
                    (card) => card.completed,
                  ).length;
                  return (
                  <li
                    key={milestone.id}
                    className="flex items-center gap-2 rounded-lg border border-border/60 px-2.5 py-2"
                  >
                    <Diamond className="size-3.5 shrink-0 text-amber-500" />
                    <span className="min-w-0 flex-1 truncate text-xs font-medium">
                      {milestone.name}
                    </span>
                    <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">
                      {linkedDone}/{linked.length}
                    </span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      {format(new Date(milestone.date), "MMM d, yyyy")}
                    </span>
                    {now > 0 &&
                      new Date(milestone.date).getTime() < now &&
                      linkedDone < linked.length && (
                        <span className="inline-flex shrink-0 items-center gap-0.5 text-[10px] font-medium text-rose-600 dark:text-rose-400">
                          <CircleAlert className="size-3" />
                          At risk
                        </span>
                      )}
                    {canManage && (
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`Delete ${milestone.name}`}
                        onClick={() => removeMilestone(milestone.id)}
                        disabled={pending}
                      >
                        <Trash2 className="size-3 text-muted-foreground" />
                      </Button>
                    )}
                  </li>
                  );
                })}
              </ul>
            )}
          </section>
          )}
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-xl border border-border/70 bg-card p-4">
            <div className="flex items-center gap-2">
              <CalendarDays className="size-4 text-muted-foreground" />
              <h2 className="text-sm font-semibold">
                {profile.value === "WATERFALL"
                  ? "Phase progress"
                  : profile.features.wipLimits
                    ? "Column load"
                    : "By list"}
              </h2>
            </div>
            <ul className="mt-3 space-y-2">
              {lists.map((list) => (
                <li key={list.id} className="flex items-center gap-2 text-xs">
                  <span className="w-28 truncate text-muted-foreground">
                    {list.title}
                  </span>
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                    <span
                      className="block h-full rounded-full bg-foreground/40"
                      style={{
                        width: `${(list.cards.length / Math.max(1, cards.length)) * 100}%`,
                      }}
                    />
                  </span>
                  <span className="w-6 text-right tabular-nums">
                    {list.cards.length}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-xl border border-border/70 bg-card p-4">
            <div className="flex items-center gap-2">
              <CircleAlert className="size-4 text-muted-foreground" />
              <h2 className="text-sm font-semibold">Recent activity</h2>
            </div>
            {activity.length === 0 ? (
              <p className="mt-4 text-sm text-muted-foreground">
                No activity yet.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {activity.slice(0, 6).map((event) => (
                  <li key={event.id} className="flex items-start gap-2 text-xs">
                    <UserAvatar
                      name={event.actor?.name ?? "System"}
                      image={event.actor?.image ?? null}
                      size="sm"
                      className="mt-0.5 shrink-0 rounded-full"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="font-medium">
                        {event.actor?.name ?? "Someone"}
                      </span>{" "}
                      <span className="text-muted-foreground">
                        {event.summary}
                      </span>
                    </span>
                    <span className="shrink-0 text-[10px] text-muted-foreground">
                      {formatDistanceToNow(new Date(event.createdAt), {
                        addSuffix: true,
                      })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {profile.features.sprints && activeSprint && sprintCards.length > 0 && (
          <section className="rounded-xl border border-border/70 bg-card p-4">
            <h2 className="text-sm font-semibold">Active sprint cards</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {sprintDone.length} of {sprintCards.length} complete
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {sprintCards.slice(0, 12).map((card) => (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => onOpenCard(card.id)}
                  className={cn(
                    "rounded-full border px-2 py-1 text-[11px]",
                    card.completed
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                      : "border-border/70 bg-background hover:border-foreground/25",
                  )}
                >
                  {card.title}
                </button>
              ))}
            </div>
          </section>
        )}
      </div>

      <MilestoneDialog
        boardId={boardId}
        open={milestoneOpen}
        onOpenChange={setMilestoneOpen}
      />
    </div>
  );
}
