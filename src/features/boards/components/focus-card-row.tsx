import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { StepTypeIcon } from "@/components/step-type-icon";
import { readableOn } from "@/lib/covers";
import { formatDueDate } from "@/lib/format";
import { priorityMeta } from "@/lib/priorities";
import { cn } from "@/lib/utils";
import { cardWorkflowNode, normalizeWorkflow } from "@/lib/workflow";

type FocusCard = {
  id: string;
  listId: string;
  title: string;
  dueAt: Date | string | null;
  priority: string;
  workflowNodeId: string | null;
  board: {
    id: string;
    name: string;
    workflow: unknown;
    stepTypes: Array<{
      id: string;
      name: string;
      description: string;
      icon: string;
      color: string;
      behaviors: unknown;
    }>;
    lists: Array<{ id: string; title: string; color: string | null }>;
    workspace: { name: string };
  };
  list: { id: string; title: string };
  labels: Array<{
    label: { id: string; name: string; color: string };
  }>;
};

export function FocusCardRow({ card }: { card: FocusCard }) {
  const dueAt = card.dueAt ? new Date(card.dueAt) : null;
  const today = new Date();
  const dueToday = dueAt !== null && dueAt.toDateString() === today.toDateString();
  const overdue = dueAt !== null && !dueToday && dueAt.getTime() < today.getTime();
  const priority = priorityMeta(card.priority);
  const workflow = normalizeWorkflow(
    card.board.workflow,
    card.board.lists,
    card.board.stepTypes,
  );
  const status = cardWorkflowNode(workflow, card);
  const visibleLabels = card.labels.slice(0, 3);
  const extraLabels = card.labels.length - visibleLabels.length;
  const subtitleParts = [card.board.workspace.name, card.board.name];
  if (status?.kind === "status" && status.label !== card.list.title) {
    subtitleParts.push(card.list.title);
  }

  return (
    <Link
      href={`/b/${card.board.id}?card=${card.id}`}
      className="group flex min-h-[56px] items-center gap-3 px-4 py-2.5 transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
    >
      <span
        aria-hidden="true"
        className={cn(
          "h-8 w-[3px] shrink-0 rounded-full",
          priority.dot,
        )}
      />
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="min-w-0 max-w-full truncate text-sm font-medium text-foreground">
            {card.title}
          </span>
          <span className="flex min-w-0 flex-wrap items-center gap-1">
            {card.priority !== "NONE" && (
              <span
                title={`Priority: ${priority.label}`}
                className={cn(
                  "inline-flex h-5 shrink-0 items-center gap-1 rounded-full border px-1.5 text-[10px] font-medium",
                  priority.chip,
                )}
              >
                <span
                  className={cn(
                    "size-1.5 shrink-0 rounded-full",
                    priority.dot,
                  )}
                />
                {priority.label}
              </span>
            )}
            {status && (status.stepType?.behaviors.showBadge ?? true) && (
              <span
                title={`Status: ${status.label}`}
                className="inline-flex h-5 max-w-[150px] shrink-0 items-center gap-1 rounded-full border border-border/70 bg-background/60 px-1.5 text-[10px] font-medium text-muted-foreground"
              >
                <span
                  className="size-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: status.color }}
                />
                <span className="truncate">{status.label}</span>
                {status.stepType && status.stepType.id !== "standard" && (
                  <span style={{ color: status.stepType.color }}>
                    <StepTypeIcon
                      icon={status.stepType.icon}
                      className="size-3"
                    />
                  </span>
                )}
              </span>
            )}
            {visibleLabels.map(({ label }) => (
              <span
                key={label.id}
                title={`Label: ${label.name}`}
                className="inline-flex h-5 max-w-[130px] shrink-0 items-center rounded-full px-2 text-[10px] font-medium shadow-sm ring-1 ring-foreground/10"
                style={{
                  backgroundColor: label.color,
                  color: readableOn(label.color),
                }}
              >
                <span className="truncate">{label.name}</span>
              </span>
            ))}
            {extraLabels > 0 && (
              <span
                title={card.labels
                  .slice(3)
                  .map(({ label }) => label.name)
                  .join(", ")}
                className="inline-flex h-5 shrink-0 items-center rounded-full border border-border/70 bg-background/60 px-1.5 text-[10px] font-medium text-muted-foreground"
              >
                +{extraLabels}
              </span>
            )}
          </span>
        </span>
        <span className="mt-0.5 block truncate text-xs text-muted-foreground">
          {subtitleParts.join(" · ")}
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
