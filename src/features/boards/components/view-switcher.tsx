"use client";

import { useRef } from "react";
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

import {
  navIndicatorTransition,
  useActiveNavIndicator,
} from "@/components/ui/use-active-nav-indicator";
import type { BoardViewMode } from "@/features/boards/types";
import { methodologyLabel, methodologyProfile } from "@/lib/methodology";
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

export function ViewSwitcher({
  boardId,
  active,
  methodology,
}: {
  boardId: string;
  active: BoardViewMode;
  methodology?: string;
}) {
  const available = methodology
    ? new Set(methodologyProfile(methodology).views)
    : null;
  const visibleViews = available
    ? VIEWS.filter((view) => available.has(view.value))
    : VIEWS;
  const switcherRef = useRef<HTMLDivElement | null>(null);
  const { rect, ready } = useActiveNavIndicator(switcherRef, active);

  return (
    <nav
      aria-label="Board views"
      className="liquid-chrome flex shrink-0 items-center gap-3 overflow-x-auto border-b px-2 py-2 sm:px-3"
    >
      <div
        ref={switcherRef}
        className="glass-control relative flex items-center gap-0.5 rounded-lg p-0.5"
      >
        {rect && (
          <span
            aria-hidden
            className={cn(
              "pointer-events-none absolute left-0 top-0 rounded-md bg-card shadow-sm ring-1 ring-border/70",
              ready && navIndicatorTransition,
            )}
            style={{
              width: rect.width,
              height: rect.height,
              opacity: ready ? 1 : 0,
              transform: `translate3d(${rect.x}px, ${rect.y}px, 0)`,
            }}
          />
        )}
        {visibleViews.map((view) => {
          const Icon = view.icon;
          const selected = view.value === active;
          return (
            <Link
              key={view.value}
              href={`/b/${boardId}?view=${view.value}`}
              aria-current={selected ? "page" : undefined}
              data-nav-active={selected ? "true" : undefined}
              className={cn(
                "relative z-10 inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                selected
                  ? "text-foreground"
                  : "text-muted-foreground hover:bg-background/60 hover:text-foreground",
              )}
            >
              <Icon className="size-3.5" />
              {view.label}
            </Link>
          );
        })}
      </div>
      {methodology && (
        <span className="ml-auto hidden shrink-0 rounded-md border border-border/60 bg-muted/30 px-2 py-1 text-[11px] font-medium text-muted-foreground sm:inline">
          {methodologyLabel(methodology)}
        </span>
      )}
    </nav>
  );
}
