"use client";

import Link from "next/link";
import {
  CalendarDays,
  Check,
  ChevronDown,
  Columns3,
  GanttChart,
  LayoutDashboard,
  ListTodo,
  Map,
  Table2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { BoardViewMode } from "@/features/boards/types";
import { methodologyLabel, methodologyProfile } from "@/lib/methodology";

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

export function ViewSwitcherDropdown({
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
  const activeView =
    visibleViews.find((view) => view.value === active) ?? visibleViews[0];
  const ActiveIcon = activeView?.icon ?? Columns3;

  return (
    <DropdownMenu
      onOpenChange={(open) => {
        // Leaflet is loaded on demand by the map view; start fetching it as
        // soon as the view menu opens so choosing Map feels instant.
        if (open) void import("leaflet");
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="h-8 shrink-0 gap-1.5 rounded-lg bg-background/60 px-2 text-xs font-medium"
          aria-label={`View: ${activeView?.label ?? "Board"}. Switch view`}
          title="Switch board view"
        >
          <ActiveIcon className="size-3.5 text-muted-foreground" />
          <span className="hidden sm:inline">{activeView?.label ?? "Board"}</span>
          <ChevronDown className="size-3 text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-52">
        <DropdownMenuLabel className="flex items-center justify-between gap-2">
          <span>Board views</span>
          {methodology && (
            <span className="text-[10px] font-normal text-muted-foreground">
              {methodologyLabel(methodology)}
            </span>
          )}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {visibleViews.map((view) => {
          const Icon = view.icon;
          const selected = view.value === active;
          return (
            <DropdownMenuItem key={view.value} asChild>
              <Link
                href={`/b/${boardId}?view=${view.value}`}
                aria-current={selected ? "page" : undefined}
                className="flex items-center gap-2"
              >
                <Icon className="size-4 text-muted-foreground" />
                <span className="flex-1">{view.label}</span>
                {selected && <Check className="size-3.5" />}
              </Link>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
