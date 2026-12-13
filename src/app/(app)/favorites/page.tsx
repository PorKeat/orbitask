import Link from "next/link";
import { Star } from "lucide-react";

import { EmptyState } from "@/components/empty-state";
import { PageContainer } from "@/components/page-container";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { BoardCard } from "@/features/boards/components/board-card";
import { requireUser } from "@/lib/auth";
import { getFavoriteBoards } from "@/lib/queries";

export default async function FavoritesPage() {
  const user = await requireUser();
  const boards = await getFavoriteBoards(user.id);

  return (
    <PageContainer>
      <PageHeader
        title="Favorites"
        description="Boards you starred, ready to jump back into."
      />

      {boards.length === 0 ? (
        <EmptyState
          title="No favorite boards yet"
          description="Star a board from its header to keep it here for quick access."
          action={
            <Button asChild>
              <Link href="/boards">Browse boards</Link>
            </Button>
          }
          hint="The star lives next to the board title."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {boards.map((board) => (
            <div
              key={board.id}
              className="min-w-0 rounded-xl border border-border/70 bg-card p-3"
            >
              <BoardCard
                board={board}
                starred
                workspaceColor={board.workspace.color}
              />
              <p className="mt-2 flex items-center gap-1.5 px-0.5 text-[11px] text-muted-foreground">
                <Star className="size-3 fill-amber-400 text-amber-400" />
                {board.workspace.name}
              </p>
            </div>
          ))}
        </div>
      )}
    </PageContainer>
  );
}
