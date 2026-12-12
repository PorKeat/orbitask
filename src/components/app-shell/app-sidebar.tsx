"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronRight,
  Home,
  LayoutGrid,
  ListChecks,
  Plus,
  Settings,
  Users,
} from "lucide-react";

import { WorkspaceAvatar } from "@/components/user-avatar";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { CreateWorkspaceDialog } from "@/features/workspaces/components/create-workspace-dialog";
import type { SidebarWorkspace } from "@/lib/types";
import { cn } from "@/lib/utils";

export function SidebarContent({
  workspaces,
  myWorkCount = 0,
  recentBoards = [],
  onNavigate,
}: {
  workspaces: SidebarWorkspace[];
  myWorkCount?: number;
  recentBoards?: Array<{ id: string; name: string; workspace: { name: string } }>;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const navFocus =
    "focus-visible:ring-2 focus-visible:ring-sidebar-ring/60 focus-visible:outline-none";
  const [open, setOpen] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(workspaces.map((workspace) => [workspace.id, true])),
  );
  const [createOpen, setCreateOpen] = useState(false);
  const navigation = [
    { label: "Home", href: "/", icon: Home, count: 0 },
    { label: "My work", href: "/my-work", icon: ListChecks, count: myWorkCount },
    { label: "Boards", href: "/boards", icon: LayoutGrid, count: 0 },
  ];

  return (
    <div className="liquid-chrome flex h-full min-h-0 flex-col text-sidebar-foreground">
      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-1 p-3">
          {navigation.map((item) => {
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                className={cn(
                  "group flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium transition-colors",
                  navFocus,
                  active
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-sidebar-foreground/85 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
                )}
              >
                <item.icon
                  className={cn(
                    "size-4",
                    active ? "text-brand" : "opacity-60",
                  )}
                />
                <span className="truncate">{item.label}</span>
                {item.count > 0 && (
                  <span
                    className={cn(
                      "ml-auto rounded px-1.5 py-0.5 text-[11px] font-medium tabular-nums",
                      active
                        ? "bg-sidebar text-sidebar-foreground"
                        : "bg-sidebar-accent text-sidebar-foreground/75",
                    )}
                  >
                    {item.count}
                  </span>
                )}
              </Link>
            );
          })}
        </div>

        {recentBoards.length > 0 && (
          <div className="mt-2">
            <div className="px-4 pb-1">
              <span className="text-xs font-medium text-sidebar-foreground/70">
                Recent
              </span>
            </div>
            <div className="space-y-0.5 px-2">
              {recentBoards.map((board) => (
                <Tooltip key={board.id}>
                  <TooltipTrigger asChild>
                    <Link
                      href={`/b/${board.id}`}
                      onClick={onNavigate}
                      className={cn(
                        "flex h-7 min-w-0 items-center gap-2 rounded-md px-2 text-[13px] text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
                        pathname === `/b/${board.id}` &&
                          "bg-sidebar-accent text-sidebar-accent-foreground",
                        navFocus,
                      )}
                    >
                      <span className="size-1.5 shrink-0 rounded-full bg-brand/70" />
                      <span className="min-w-0 truncate">{board.name}</span>
                    </Link>
                  </TooltipTrigger>
                  <TooltipContent side="right" align="center" className="max-w-72">
                    {board.name}
                  </TooltipContent>
                </Tooltip>
              ))}
            </div>
          </div>
        )}

        <div className="mt-3 flex items-center justify-between px-4 pb-1">
          <span className="text-xs font-medium text-sidebar-foreground/70">
            Workspaces
          </span>
          <Button
            variant="ghost"
            size="icon-xs"
            className="text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            onClick={() => setCreateOpen(true)}
            aria-label="Create workspace"
          >
            <Plus className="size-3.5" />
          </Button>
        </div>

        <div className="space-y-1 px-2 pb-4">
          {workspaces.map((workspace) => {
            const isOpen = open[workspace.id] ?? true;
            const workspaceActive =
              pathname.startsWith(`/w/${workspace.id}`) ||
              workspace.boards.some((board) => pathname === `/b/${board.id}`);
            return (
              <Collapsible
                key={workspace.id}
                open={isOpen}
                onOpenChange={(next) =>
                  setOpen((current) => ({ ...current, [workspace.id]: next }))
                }
              >
                <div
                  className={cn(
                    "group flex items-center gap-2 rounded-lg px-2 py-1.5 transition-colors hover:bg-sidebar-accent/60",
                    workspaceActive && "bg-sidebar-accent/40",
                  )}
                >
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Link
                        href={`/w/${workspace.id}`}
                        onClick={onNavigate}
                        className={cn(
                          "flex min-w-0 flex-1 items-center gap-2.5 rounded-md",
                          navFocus,
                        )}
                      >
                        <WorkspaceAvatar
                          name={workspace.name}
                          color={workspace.color}
                          className="size-7 rounded-md text-[11px]"
                        />
                        <span className="block min-w-0 truncate text-sm font-medium">
                          {workspace.name}
                        </span>
                      </Link>
                    </TooltipTrigger>
                    <TooltipContent
                      side="right"
                      align="center"
                      className="max-w-72"
                    >
                      {workspace.name}
                    </TooltipContent>
                  </Tooltip>
                  <CollapsibleTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={isOpen ? "Collapse workspace" : "Expand workspace"}
                      className="text-sidebar-foreground/50 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                    >
                      <ChevronRight
                        className={cn(
                          "size-3.5 transition-transform duration-200",
                          isOpen && "rotate-90",
                        )}
                      />
                    </Button>
                  </CollapsibleTrigger>
                </div>

                <CollapsibleContent className="overflow-hidden">
                  <div className="ml-4 space-y-0.5 border-l border-sidebar-border/70 py-1 pl-3">
                    {workspace.boards.length === 0 && (
                      <p className="py-1 text-xs text-sidebar-foreground/40">
                        No boards yet
                      </p>
                    )}
                    {workspace.boards.map((board) => {
                      const active = pathname === `/b/${board.id}`;
                      return (
                        <Tooltip key={board.id}>
                          <TooltipTrigger asChild>
                            <Link
                              href={`/b/${board.id}`}
                              onClick={onNavigate}
                              className={cn(
                                "flex h-7 min-w-0 items-center gap-2 rounded-md px-2 text-[13px] transition-colors",
                                navFocus,
                                active
                                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                                  : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
                              )}
                            >
                              <span
                                className={cn(
                                  "size-1.5 shrink-0 rounded-full",
                                  active ? "bg-brand" : "bg-current opacity-50",
                                )}
                              />
                              <span className="min-w-0 truncate">
                                {board.name}
                              </span>
                            </Link>
                          </TooltipTrigger>
                          <TooltipContent
                            side="right"
                            align="center"
                            className="max-w-72"
                          >
                            {board.name}
                          </TooltipContent>
                        </Tooltip>
                      );
                    })}
                    <div className="flex items-center gap-1 pt-1">
                      <Link
                        href={`/w/${workspace.id}/members`}
                        onClick={onNavigate}
                        className={cn(
                          "flex h-7 flex-1 items-center gap-2 rounded-md px-2 text-xs text-sidebar-foreground/65 transition-colors hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
                          navFocus,
                        )}
                      >
                        <Users className="size-3.5" />
                        Members
                      </Link>
                      <Link
                        href={`/w/${workspace.id}/settings`}
                        onClick={onNavigate}
                        className="flex size-7 items-center justify-center rounded-md text-sidebar-foreground/65 transition-colors hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground"
                        aria-label={`${workspace.name} settings`}
                      >
                        <Settings className="size-3.5" />
                      </Link>
                    </div>
                  </div>
                </CollapsibleContent>
              </Collapsible>
            );
          })}
        </div>
      </ScrollArea>

      <CreateWorkspaceDialog
        open={createOpen}
        onOpenChange={(next) => {
          setCreateOpen(next);
          if (!next) onNavigate?.();
        }}
      />
    </div>
  );
}
