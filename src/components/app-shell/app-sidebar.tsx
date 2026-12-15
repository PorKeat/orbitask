"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeft,
  Bell,
  ChevronRight,
  Home,
  Keyboard,
  LayoutGrid,
  ListChecks,
  Palette,
  Plus,
  Settings,
  Star,
  UserRound,
  Users,
} from "lucide-react";

import { usePreferences } from "@/components/preferences-provider";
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
import {
  navIndicatorTransition,
  useActiveNavIndicator,
} from "@/components/ui/use-active-nav-indicator";
import { CreateWorkspaceDialog } from "@/features/workspaces/components/create-workspace-dialog";
import type { SidebarWorkspace } from "@/lib/types";
import { cn } from "@/lib/utils";
import { workspaceLogoUrl } from "@/lib/workspace-logo";

function SidebarLabel({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  const label = (
    <span className={cn("block min-w-0 truncate", className)}>
      {name}
    </span>
  );

  // The sidebar is narrow; long labels are the only ones that need a tooltip.
  if (name.length <= 20) return label;

  return (
    <Tooltip>
      <TooltipTrigger asChild>{label}</TooltipTrigger>
      <TooltipContent side="right" align="center">
        {name}
      </TooltipContent>
    </Tooltip>
  );
}

const RECENT_BOARDS_LIMIT = 3;

const SETTINGS_SECTIONS = [
  { href: "/settings/profile", label: "Profile", icon: UserRound },
  { href: "/settings/appearance", label: "Appearance", icon: Palette },
  { href: "/settings/notifications", label: "Notifications", icon: Bell },
  { href: "/settings/workspaces", label: "Workspaces", icon: LayoutGrid },
  { href: "/settings/shortcuts", label: "Shortcuts", icon: Keyboard },
];

function SettingsSidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const navRef = useRef<HTMLElement | null>(null);
  const { rect, ready } = useActiveNavIndicator(navRef, pathname);

  return (
    <div className="liquid-chrome flex h-full min-h-0 flex-col text-sidebar-foreground">
      <div className="border-b border-sidebar-border/70 px-3 py-3">
        <Link
          href="/"
          onClick={onNavigate}
          className="flex h-8 w-fit items-center gap-1.5 rounded-md px-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring/60 focus-visible:outline-none"
        >
          <ArrowLeft className="size-3.5" />
          Back to app
        </Link>
        <div className="mt-3 flex items-center gap-2 px-1.5">
          <Settings className="size-4 text-brand" />
          <p className="text-sm font-semibold">Settings</p>
        </div>
      </div>

      <nav
        ref={navRef}
        aria-label="Settings"
        className="relative min-h-0 flex-1 space-y-0.5 overflow-y-auto p-3"
      >
        {rect && (
          <span
            aria-hidden
            className={cn(
              "pointer-events-none absolute left-0 top-0 rounded-lg bg-sidebar-accent",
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
        {SETTINGS_SECTIONS.map((section) => {
          const Icon = section.icon;
          const active =
            pathname === section.href ||
            (pathname === "/settings" && section.href === "/settings/appearance");
          return (
            <Link
              key={section.href}
              href={section.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              data-nav-active={active ? "true" : undefined}
              className={cn(
                "relative z-10 flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium transition-colors",
                active
                  ? "text-sidebar-accent-foreground"
                  : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
              )}
            >
              <Icon
                className={cn(
                  "size-4 shrink-0",
                  active ? "text-brand" : "text-sidebar-foreground/60",
                )}
              />
              {section.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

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
  const navRef = useRef<HTMLElement | null>(null);
  const { rect: navRect, ready: navReady } = useActiveNavIndicator(
    navRef,
    pathname,
  );
  const navFocus =
    "focus-visible:ring-2 focus-visible:ring-sidebar-ring/60 focus-visible:outline-none";
  const { sidebarCollapsedDefault } = usePreferences();
  const [open, setOpen] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(
      workspaces.map((workspace) => [
        workspace.id,
        !sidebarCollapsedDefault,
      ]),
    ),
  );

  useEffect(() => {
    setOpen(
      Object.fromEntries(
        workspaces.map((workspace) => [
          workspace.id,
          !sidebarCollapsedDefault,
        ]),
      ),
    );
    // Only reset when the default changes; per-workspace toggles are local.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sidebarCollapsedDefault]);
  const [createOpen, setCreateOpen] = useState(false);
  const visibleRecentBoards = recentBoards.slice(0, RECENT_BOARDS_LIMIT);

  if (pathname === "/settings" || pathname.startsWith("/settings/")) {
    return <SettingsSidebar onNavigate={onNavigate} />;
  }

  const navigation = [
    { label: "Home", href: "/", icon: Home, count: 0 },
    { label: "My work", href: "/my-work", icon: ListChecks, count: myWorkCount },
    { label: "Favorites", href: "/favorites", icon: Star, count: 0 },
    { label: "Boards", href: "/boards", icon: LayoutGrid, count: 0 },
  ];

  return (
    <div className="liquid-chrome flex h-full min-h-0 min-w-0 flex-col overflow-hidden text-sidebar-foreground">
      <nav
        ref={navRef}
        aria-label="Primary"
        className="relative min-w-0 shrink-0 space-y-1 p-3"
      >
        {navRect && (
          <span
            aria-hidden
            className={cn(
              "pointer-events-none absolute left-0 top-0 rounded-lg bg-sidebar-accent",
              navReady && navIndicatorTransition,
            )}
            style={{
              width: navRect.width,
              height: navRect.height,
              opacity: navReady ? 1 : 0,
              transform: `translate3d(${navRect.x}px, ${navRect.y}px, 0)`,
            }}
          />
        )}
        {navigation.map((item) => {
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              data-nav-active={active ? "true" : undefined}
              className={cn(
                "group relative z-10 flex h-9 min-w-0 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium transition-colors duration-150",
                navFocus,
                active
                  ? "text-sidebar-accent-foreground"
                  : "text-sidebar-foreground/85 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
              )}
            >
              <item.icon
                className={cn(
                  "size-4 shrink-0",
                  active ? "text-brand" : "opacity-60",
                )}
              />
              <span className="min-w-0 truncate">{item.label}</span>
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
      </nav>

      {visibleRecentBoards.length > 0 && (
        <nav aria-label="Recent boards" className="min-w-0 shrink-0">
          <div className="px-4 pb-1">
            <span className="text-xs font-medium text-sidebar-foreground/70">
              Recent
            </span>
          </div>
          <div className="min-w-0 space-y-0.5 px-2">
            {visibleRecentBoards.map((board) => {
              const active = pathname === `/b/${board.id}`;
              return (
                <Link
                  key={board.id}
                  href={`/b/${board.id}`}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-7 min-w-0 items-center gap-2 rounded-md px-2 text-[13px] transition-colors duration-150",
                    active
                      ? "bg-sidebar-accent text-sidebar-accent-foreground"
                      : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
                    navFocus,
                  )}
                >
                  <span className="size-1.5 shrink-0 rounded-full bg-brand/70" />
                  <SidebarLabel name={board.name} />
                </Link>
              );
            })}
          </div>
        </nav>
      )}

      <div className="mt-3 flex shrink-0 items-center justify-between px-4 pb-1">
        <span className="text-xs font-medium text-sidebar-foreground/70">
          Workspaces
        </span>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-xs"
              className="text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              onClick={() => setCreateOpen(true)}
              aria-label="Create workspace"
            >
              <Plus className="size-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Create workspace</TooltipContent>
        </Tooltip>
      </div>

      <ScrollArea
        aria-label="Workspaces"
        className="min-h-0 min-w-0 flex-1"
      >
        <div className="min-w-0 space-y-1 px-2 pb-4">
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
                    "group flex min-w-0 max-w-full items-center gap-2 rounded-lg px-2 py-1.5 transition-colors duration-150 hover:bg-sidebar-accent/60",
                    workspaceActive && "bg-sidebar-accent/40",
                  )}
                >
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
                      image={workspaceLogoUrl(workspace)}
                      className="size-7 shrink-0 rounded-md text-[11px]"
                    />
                    <SidebarLabel
                      name={workspace.name}
                      className="text-sm font-medium"
                    />
                  </Link>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <CollapsibleTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          aria-label={
                            isOpen ? "Collapse workspace" : "Expand workspace"
                          }
                          className="shrink-0 text-sidebar-foreground/50 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                        >
                          <ChevronRight
                            className={cn(
                              "size-3.5 transition-transform duration-200",
                              isOpen && "rotate-90",
                            )}
                          />
                        </Button>
                      </CollapsibleTrigger>
                    </TooltipTrigger>
                    <TooltipContent>
                      {isOpen ? "Collapse workspace" : "Expand workspace"}
                    </TooltipContent>
                  </Tooltip>
                </div>

                <CollapsibleContent className="sidebar-collapsible overflow-hidden">
                  <div className="ml-4 min-w-0 space-y-0.5 border-l border-sidebar-border/70 py-1 pl-3">
                    {workspace.boards.length === 0 && (
                      <p className="py-1 text-xs text-sidebar-foreground/45">
                        No boards yet
                      </p>
                    )}
                    {workspace.boards.map((board) => {
                      const active = pathname === `/b/${board.id}`;
                      return (
                        <Link
                          key={board.id}
                          href={`/b/${board.id}`}
                          onClick={onNavigate}
                          aria-current={active ? "page" : undefined}
                          className={cn(
                            "flex h-7 min-w-0 items-center gap-2 rounded-md px-2 text-[13px] transition-colors duration-150",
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
                          <SidebarLabel name={board.name} />
                        </Link>
                      );
                    })}
                    <div className="flex items-center gap-1 pt-1">
                      <Link
                        href={`/w/${workspace.id}/members`}
                        onClick={onNavigate}
                        className={cn(
                          "flex h-7 min-w-0 flex-1 items-center gap-2 rounded-md px-2 text-xs text-sidebar-foreground/65 transition-colors hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
                          navFocus,
                        )}
                      >
                        <Users className="size-3.5 shrink-0" />
                        <span className="truncate">Members</span>
                      </Link>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Link
                            href={`/w/${workspace.id}/settings`}
                            onClick={onNavigate}
                            className="flex size-7 shrink-0 items-center justify-center rounded-md text-sidebar-foreground/65 transition-colors hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground"
                            aria-label={`${workspace.name} settings`}
                          >
                            <Settings className="size-3.5" />
                          </Link>
                        </TooltipTrigger>
                        <TooltipContent>Workspace settings</TooltipContent>
                      </Tooltip>
                    </div>
                  </div>
                </CollapsibleContent>
              </Collapsible>
            );
          })}
        </div>
      </ScrollArea>

      {createOpen && (
        <CreateWorkspaceDialog
          open
          onOpenChange={(next) => {
            setCreateOpen(next);
            if (!next) onNavigate?.();
          }}
        />
      )}
    </div>
  );
}
