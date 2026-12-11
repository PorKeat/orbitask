import Link from "next/link";
import { ArrowUpRight, Clock3, LayoutTemplate } from "lucide-react";

import { BoardCover } from "@/features/boards/components/board-card";
import { FocusCardRow } from "@/features/boards/components/focus-card-row";
import { EmptyWorkspaceState } from "@/features/workspaces/components/empty-workspace-state";
import { WorkspaceSection } from "@/features/workspaces/components/workspace-section";
import { TemplateMiniRow } from "@/features/templates/components/template-mini-row";
import { requireUser } from "@/lib/auth";
import { getHomeData } from "@/lib/queries";
import { BOARD_TEMPLATES } from "@/lib/templates";
import type { WorkspaceOption } from "@/lib/types";

export default async function HomePage() {
  const user = await requireUser();
  const { workspaces, recentlyViewed, focusCards, stats } = await getHomeData(
    user.id,
  );

  const workspaceOptions: WorkspaceOption[] = workspaces.map((workspace) => ({
    id: workspace.id,
    name: workspace.name,
    color: workspace.color,
  }));

  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <header>
        <h1 className="text-[26px] font-semibold tracking-tight sm:text-[28px]">
          Home
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Here&apos;s what needs you, {user.name?.trim().split(/\s+/)[0] ?? "there"}.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span className="whitespace-nowrap">
            <span className="font-medium tabular-nums text-foreground">
              {stats.boards}
            </span>{" "}
            {stats.boards === 1 ? "board" : "boards"}
          </span>
          <span className="whitespace-nowrap">
            <span className="font-medium tabular-nums text-foreground">
              {stats.openCards}
            </span>{" "}
            open {stats.openCards === 1 ? "card" : "cards"}
          </span>
          <span className="whitespace-nowrap">
            <span className="font-medium tabular-nums text-foreground">
              {stats.dueSoon}
            </span>{" "}
            due this week
          </span>
        </div>
      </header>

      <div
        className={
          workspaces.length > 0
            ? "mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_320px]"
            : "mt-8"
        }
      >
        <div className="min-w-0 space-y-9">
          {focusCards.length > 0 && (
            <section className="overflow-hidden rounded-lg border border-border bg-card">
              <div className="flex items-center justify-between border-b border-border/70 px-4 py-3">
                <div>
                  <h2 className="text-sm font-semibold">Focus</h2>
                  <p className="text-xs text-muted-foreground">
                    Assigned to you
                  </p>
                </div>
                <Link
                  href="/my-work"
                  className="flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  View all
                  <ArrowUpRight className="size-3" />
                </Link>
              </div>
              <div className="divide-y divide-border/60">
                {focusCards.map((card) => (
                  <FocusCardRow key={card.id} card={card} />
                ))}
              </div>
            </section>
          )}

          <section>
            <div className="flex items-end justify-between">
              <div>
                <h2 className="text-sm font-semibold">Workspaces</h2>
                <p className="text-xs text-muted-foreground">
                  Your team&apos;s boards and members
                </p>
              </div>
            </div>

            {workspaces.length === 0 ? (
              <div className="mt-3">
                <EmptyWorkspaceState />
              </div>
            ) : (
              <div className="mt-4 space-y-8">
                {workspaces.map((workspace) => (
                  <WorkspaceSection
                    key={workspace.id}
                    workspace={workspace}
                    memberCount={workspace.members.length}
                  />
                ))}
              </div>
            )}
          </section>
        </div>

        {workspaces.length > 0 && (
          <aside className="space-y-4 lg:sticky lg:top-6">
            <section className="overflow-hidden rounded-lg border border-border bg-card">
              <div className="flex items-center justify-between border-b border-border/70 px-4 py-3">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  <Clock3 className="size-3.5 text-muted-foreground" />
                  Recently viewed
                </h2>
                <Link
                  href="/boards"
                  className="text-xs text-muted-foreground transition-colors hover:text-foreground"
                >
                  All boards
                </Link>
              </div>
              {recentlyViewed.length === 0 ? (
                <p className="px-4 py-4 text-xs text-muted-foreground">
                  Open a board and it will show up here.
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
            </section>

            {workspaceOptions.length > 0 && (
              <section className="overflow-hidden rounded-lg border border-border bg-card">
                <div className="flex items-center justify-between border-b border-border/70 px-4 py-3">
                  <h2 className="flex items-center gap-2 text-sm font-semibold">
                    <LayoutTemplate className="size-3.5 text-muted-foreground" />
                    Templates
                  </h2>
                  <Link
                    href="/templates"
                    className="text-xs text-muted-foreground transition-colors hover:text-foreground"
                  >
                    Browse all
                  </Link>
                </div>
                <div className="divide-y divide-border/60">
                  {BOARD_TEMPLATES.map((template) => (
                    <TemplateMiniRow
                      key={template.id}
                      template={template}
                      workspaces={workspaceOptions}
                    />
                  ))}
                </div>
              </section>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
