import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowUpRight,
  CalendarDays,
  Flag,
  Globe2,
  LayoutGrid,
} from "lucide-react";

import { PageContainer } from "@/components/page-container";
import { UserAvatar } from "@/components/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/brand/logo";
import { BoardCover } from "@/features/boards/components/board-card";
import { formatDueDate } from "@/lib/format";
import { priorityMeta } from "@/lib/priorities";
import { getCurrentUser } from "@/lib/auth";
import { getPublicBoardData } from "@/lib/queries";
import { cn } from "@/lib/utils";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ boardId: string }>;
}): Promise<Metadata> {
  const { boardId } = await params;
  const board = await getPublicBoardData(boardId);
  if (!board) return { title: "Board not found — Orbitask" };
  return {
    title: `${board.name} — Orbitask`,
    description: `View ${board.name}, a public board in ${board.workspace.name}.`,
    openGraph: {
      title: `${board.name} — Orbitask`,
      description: `A public board in ${board.workspace.name}.`,
    },
  };
}

export default async function PublicBoardPage({
  params,
}: {
  params: Promise<{ boardId: string }>;
}) {
  const { boardId } = await params;
  const [board, user] = await Promise.all([
    getPublicBoardData(boardId),
    getCurrentUser(),
  ]);
  if (!board) notFound();

  return (
    <main className="min-h-dvh bg-background">
      <header className="sticky top-0 z-20 border-b border-border/60 bg-background/80 backdrop-blur-xl">
        <div className="mx-auto flex h-14 w-full max-w-[1400px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Logo href="/" size="sm" />
          <div className="flex items-center gap-2">
            <Badge
              variant="outline"
              className="hidden gap-1 text-[11px] text-muted-foreground sm:inline-flex"
            >
              <Globe2 className="size-3" />
              Public board
            </Badge>
            {user ? (
              <Button asChild size="sm" variant="outline">
                <Link href={`/b/${board.id}`}>
                  Open board
                  <ArrowUpRight className="size-3.5" />
                </Link>
              </Button>
            ) : (
              <Button asChild size="sm" variant="outline">
                <Link href="/login">Sign in</Link>
              </Button>
            )}
          </div>
        </div>
      </header>

      <div className="relative">
        <BoardCover
          board={board}
          className="h-36 w-full rounded-none ring-0 sm:h-44"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-background via-background/20 to-transparent" />
      </div>

      <PageContainer className="max-w-[1400px] pt-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid size-14 shrink-0 place-items-center rounded-2xl border border-border/70 bg-background shadow-sm">
              <LayoutGrid className="size-6 text-brand" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
                  {board.name}
                </h1>
                <Badge variant="outline" className="gap-1">
                  <Globe2 className="size-3" />
                  Public
                </Badge>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                {board.workspace.name} · Read-only public view
              </p>
            </div>
          </div>
          <Button
            asChild
            variant="outline"
            size="sm"
            className="w-full sm:ml-auto sm:w-auto"
          >
            <Link href={user ? `/b/${board.id}` : `/login?next=/b/${board.id}`}>
              {user ? "Open board" : "Open in Orbitask"}
              <ArrowUpRight className="size-3.5" />
            </Link>
          </Button>
        </div>

        <div className="mt-6 flex gap-4 overflow-x-auto pb-6">
          {board.lists.map((list) => (
            <section
              key={list.id}
              className="w-[280px] shrink-0 rounded-xl border border-border/70 bg-muted/30 p-3"
            >
              <div className="flex items-center justify-between gap-2 px-1 pb-2">
                <h2 className="truncate text-sm font-semibold">{list.title}</h2>
                <span className="text-xs text-muted-foreground">
                  {list.cards.length}
                </span>
              </div>

              <div className="space-y-2">
                {list.cards.map((card) => {
                  const priority = priorityMeta(card.priority);
                  return (
                    <article
                      key={card.id}
                      className="rounded-lg border border-border/60 bg-card p-3 shadow-sm"
                    >
                      {card.labels.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {card.labels.map(({ label }) => (
                            <span
                              key={label.name}
                              title={label.name}
                              className="h-1.5 w-8 rounded-full"
                              style={{ backgroundColor: label.color }}
                            />
                          ))}
                        </div>
                      )}
                      <h3 className="mt-1.5 text-sm leading-snug font-medium">
                        {card.title}
                      </h3>
                      {card.description && (
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                          {card.description}
                        </p>
                      )}
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                        {card.dueAt && (
                          <span className="inline-flex items-center gap-1">
                            <CalendarDays className="size-3" />
                            {formatDueDate(card.dueAt)}
                          </span>
                        )}
                        {card.priority !== "NONE" && (
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5",
                              priority.chip,
                            )}
                          >
                            <Flag className="size-2.5" />
                            {priority.label}
                          </span>
                        )}
                      </div>
                      {card.members.length > 0 && (
                        <div className="mt-2 flex -space-x-1.5">
                          {card.members.slice(0, 4).map((member, index) => (
                            <UserAvatar
                              key={`${member.user.name ?? "member"}-${index}`}
                              name={member.user.name}
                              image={member.user.image}
                              size="sm"
                              className="ring-2 ring-card"
                            />
                          ))}
                        </div>
                      )}
                    </article>
                  );
                })}
                {list.cards.length === 0 && (
                  <p className="px-1 py-6 text-center text-xs text-muted-foreground">
                    No cards yet.
                  </p>
                )}
              </div>
            </section>
          ))}
        </div>
      </PageContainer>

      <footer className="border-t border-border/60 py-6 text-center text-xs text-muted-foreground">
        Powered by Orbitask · This board is public. Only workspace members can
        edit.
      </footer>
    </main>
  );
}
