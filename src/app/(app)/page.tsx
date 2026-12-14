import Link from "next/link";
import { format } from "date-fns";
import { ArrowUpRight, CalendarDays } from "lucide-react";

import { PageContainer } from "@/components/page-container";
import { PageHeader } from "@/components/page-header";
import { Panel, PanelHeader } from "@/components/panel";
import { BoardCover } from "@/features/boards/components/board-card";
import { FocusCardRow } from "@/features/boards/components/focus-card-row";
import { EmptyWorkspaceState } from "@/features/workspaces/components/empty-workspace-state";
import { requireUser } from "@/lib/auth";
import { getHomeData } from "@/lib/queries";
import { WorkspaceAvatar } from "@/components/user-avatar";
import { cn } from "@/lib/utils";
import { workspaceLogoUrl } from "@/lib/workspace-logo";

export default async function HomePage() {
  const user = await requireUser();
  const { workspaces, recentlyViewed, focusCards, week, stats } =
    await getHomeData(user.id);

  const firstName = user.name?.trim().split(/\s+/)[0] ?? "there";
  const maxWeek = Math.max(1, ...week.map((day) => day.count));

  const metrics = [
    { label: "Assigned to you", value: stats.assigned },
    { label: "Due this week", value: stats.dueThisWeek },
    { label: "Overdue", value: stats.overdue, destructive: stats.overdue > 0 },
    { label: "Open cards", value: stats.openCards },
  ];

  return (
    <PageContainer>
      <PageHeader
        title="Home"
        description={`Here's what needs you, ${firstName}.`}
      />

      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-4">
        {metrics.map((metric) => (
          <div key={metric.label} className="bg-card px-4 py-4 sm:px-5">
            <p className="text-[11px] font-medium text-muted-foreground">
              {metric.label}
            </p>
            <p
              className={cn(
                "mt-1 text-[28px] font-semibold tracking-tight tabular-nums",
                metric.destructive && "text-destructive",
              )}
            >
              {metric.value}
            </p>
          </div>
        ))}
      </div>

      {workspaces.length === 0 ? (
        <div className="mt-8">
          <EmptyWorkspaceState />
        </div>
      ) : (
        <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 lg:col-start-1 lg:row-start-1">
            <Panel>
              <PanelHeader
                title="Focus"
                description="Assigned to you"
                action={
                  <Link
                    href="/my-work"
                    className="flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                  >
                    View all
                    <ArrowUpRight className="size-3" />
                  </Link>
                }
              />

              {focusCards.length > 0 ? (
                <div className="divide-y divide-border/60">
                  {focusCards.map((card) => (
                    <FocusCardRow key={card.id} card={card} />
                  ))}
                </div>
              ) : (
                <div className="px-4 py-6">
                  <p className="text-sm font-medium">
                    Nothing assigned to you.
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Open a board and assign yourself a card to build your focus
                    list.
                  </p>
                  <Link
                    href="/boards"
                    className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                  >
                    Go to boards
                    <ArrowUpRight className="size-3" />
                  </Link>
                </div>
              )}
            </Panel>
          </div>

          <aside className="space-y-4 lg:sticky lg:top-6 lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <Panel>
              <PanelHeader
                title="This week"
                description="Assigned cards due"
                action={
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {stats.dueThisWeek} due
                  </span>
                }
              />
              {stats.dueThisWeek === 0 ? (
                <div className="flex flex-col items-center px-4 py-8 text-center">
                  <CalendarDays className="size-5 text-muted-foreground" />
                  <p className="mt-2 text-sm font-medium">
                    {stats.overdue > 0
                      ? "Nothing due this week"
                      : "Your week is clear"}
                  </p>
                  <p className="mt-1 max-w-[220px] text-xs leading-relaxed text-muted-foreground">
                    {stats.overdue > 0
                      ? "Nothing else is due in the next 7 days."
                      : "No assigned cards are due in the next 7 days."}
                  </p>
                  {stats.overdue > 0 && (
                    <p className="mt-3 text-xs font-medium text-destructive">
                      {stats.overdue} overdue{" "}
                      {stats.overdue === 1 ? "card" : "cards"}.
                    </p>
                  )}
                </div>
              ) : (
                <div className="px-4 py-4">
                  <div
                    className="flex h-28 items-end gap-2"
                    role="group"
                    aria-label="Assigned cards due over the next 7 days"
                  >
                    {week.map((day) => {
                      const height = Math.max(
                        14,
                        (day.count / maxWeek) * 100,
                      );
                      return (
                        <div
                          key={day.date}
                          className="flex min-w-0 flex-1 flex-col items-center gap-1"
                          title={`${format(new Date(day.date), "EEEE, MMMM d")}: ${day.count} due`}
                        >
                          <span className="text-[11px] font-medium tabular-nums text-muted-foreground">
                            {day.count || ""}
                          </span>
                          <div className="flex h-16 w-full items-end overflow-hidden rounded-sm border-b border-border/50">
                            <span
                              className={cn(
                                "w-full rounded-sm",
                                day.count > 0
                                  ? "bg-brand/75"
                                  : "bg-border",
                                day.label === "Today" && "bg-brand",
                              )}
                              style={{ height: `${height}%` }}
                            />
                          </div>
                          <span
                            className={cn(
                              "truncate text-[11px]",
                              day.label === "Today"
                                ? "font-medium text-foreground"
                                : "text-muted-foreground",
                            )}
                          >
                            {day.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {stats.overdue > 0 && (
                    <p className="mt-3 border-t border-border/60 pt-3 text-xs text-destructive">
                      {stats.overdue} overdue{" "}
                      {stats.overdue === 1 ? "card" : "cards"}.
                    </p>
                  )}
                </div>
              )}
            </Panel>

            <Panel>
              <PanelHeader
                title="Recently viewed"
                action={
                  <Link
                    href="/boards"
                    className="text-xs text-muted-foreground transition-colors hover:text-foreground"
                  >
                    All boards
                  </Link>
                }
              />

              {recentlyViewed.length === 0 ? (
                <p className="px-4 py-4 text-xs text-muted-foreground">
                  Boards you open will show up here.
                </p>
              ) : (
                <div className="divide-y divide-border/60">
                  {recentlyViewed.map(({ board }) => (
                    <Link
                      key={board.id}
                      href={`/b/${board.id}`}
                      className="group flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
                    >
                      <BoardCover board={board} className="size-9 shrink-0" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">
                          {board.name}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {board.workspace.name}
                        </span>
                      </span>
                      <ArrowUpRight className="size-3.5 text-muted-foreground/40 transition-colors group-hover:text-muted-foreground" />
                    </Link>
                  ))}
                </div>
              )}
            </Panel>
          </aside>

          <div className="min-w-0 lg:col-start-1 lg:row-start-2">
            <Panel>
              <PanelHeader
                title="Workspaces"
                description="Your team's boards and members"
                action={
                  <Link
                    href="/boards"
                    className="flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                  >
                    All boards
                    <ArrowUpRight className="size-3" />
                  </Link>
                }
              />
              <div className="divide-y divide-border/60">
                {workspaces.map((workspace) => (
                  <div
                    key={workspace.id}
                    className="flex items-start gap-3 px-4 py-3.5"
                  >
                    <WorkspaceAvatar
                      name={workspace.name}
                      color={workspace.color}
                      image={workspaceLogoUrl(workspace)}
                      className="size-8 rounded-md text-[11px]"
                    />
                    <div className="min-w-0 flex-1 overflow-hidden">
                      <div className="flex min-w-0 items-baseline gap-x-2">
                        <Link
                          href={`/w/${workspace.id}`}
                          title={workspace.name}
                          className="block min-w-0 max-w-[420px] truncate text-sm font-medium hover:underline"
                        >
                          {workspace.name}
                        </Link>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {workspace.boards.length}{" "}
                          {workspace.boards.length === 1 ? "board" : "boards"} ·{" "}
                          {workspace.members.length}{" "}
                          {workspace.members.length === 1 ? "member" : "members"}
                        </span>
                      </div>

                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {workspace.boards.length === 0 ? (
                          <span className="text-xs text-muted-foreground">
                            No boards yet
                          </span>
                        ) : (
                          workspace.boards.slice(0, 6).map((board) => (
                            <Link
                              key={board.id}
                              href={`/b/${board.id}`}
                              className="inline-flex h-6 items-center gap-1.5 rounded-md border border-border/70 bg-background px-1.5 text-[11px] font-medium text-foreground/80 transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                            >
                              <BoardCover
                                board={board}
                                className="size-4 rounded-[3px]"
                              />
                              <span className="max-w-[140px] truncate">
                                {board.name}
                              </span>
                            </Link>
                          ))
                        )}
                        {workspace.boards.length > 6 && (
                          <span className="inline-flex h-6 items-center rounded-md bg-muted px-1.5 text-[11px] text-muted-foreground">
                            +{workspace.boards.length - 6}
                          </span>
                        )}
                      </div>
                    </div>
                    <Link
                      href={`/w/${workspace.id}`}
                      className="mt-0.5 flex shrink-0 items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
                    >
                      Open
                      <ArrowUpRight className="size-3" />
                    </Link>
                  </div>
                ))}
              </div>
            </Panel>
          </div>
        </div>
      )}
    </PageContainer>
  );
}
