"use client";

import Link from "next/link";
import {
  CalendarDays,
  Columns3,
  GanttChart,
  LayoutDashboard,
  ListTodo,
  Map,
  Table2,
} from "lucide-react";

import type { BoardViewMode } from "@/features/boards/types";
import { cn } from "@/lib/utils";

const VIEWS: Array<{
  value: BoardViewMode;
  label: string;
  icon: typeof Columns3;
}> = [
  { value: "board", label: "Board", icon: Columns3 },
  { value: "backlog", label: "Backlog", icon: ListTodo },
  { value: "table", label: "Table", icon: Table2 },
  { value: "calendar", label: "Calendar", icon: CalendarDays },
  { value: "timeline", label: "Timeline", icon: GanttChart },
  { value: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { value: "map", label: "Map", icon: Map },
];

const METHODOLOGY_LABELS: Record<string, string> = {
  KANBAN: "Kanban",
  SCRUM: "Scrum",
  SCRUMBAN: "Scrumban",
  AGILE: "Agile",
  WATERFALL: "Waterfall",
  HYBRID: "Hybrid",
};

export function ViewSwitcher({
  boardId,
  active,
  methodology,
}: {
  boardId: string;
  active: BoardViewMode;
  methodology?: string;
}) {
  return (
    <nav
      aria-label="Board views"
      className="flex shrink-0 items-center gap-0.5 overflow-x-auto border-b border-border/70 bg-background px-2 py-1.5 sm:px-3"
    >
      {VIEWS.map((view) => {
        const Icon = view.icon;
        const selected = view.value === active;
        return (
          <Link
            key={view.value}
            href={`/b/${boardId}?view=${view.value}`}
            aria-current={selected ? "page" : undefined}
            className={cn(
              "inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              selected
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
            )}
          >
            <Icon className="size-3.5" />
            {view.label}
          </Link>
        );
      })}
      {methodology && (
        <span className="ml-auto hidden shrink-0 rounded-full border border-border/70 bg-muted/40 px-2 py-0.5 text-[10px] font-medium text-muted-foreground sm:inline">
          {METHODOLOGY_LABELS[methodology] ?? methodology}
        </span>
      )}
    </nav>
  );
}
