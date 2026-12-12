import Image from "next/image";
import Link from "next/link";
import { Globe2, Lock, Star } from "lucide-react";

import { coverStyle } from "@/lib/covers";
import { cn } from "@/lib/utils";

export type BoardCardData = {
  id: string;
  name: string;
  coverType: "GRADIENT" | "IMAGE";
  coverPreset: string;
  coverImagePath: string | null;
  visibility?: "PRIVATE" | "WORKSPACE" | "PUBLIC";
};

export function BoardCover({
  board,
  className,
}: {
  board: BoardCardData;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-xl ring-1 ring-black/10",
        className,
      )}
      style={
        board.coverType === "IMAGE"
          ? undefined
          : { backgroundImage: coverStyle(board.coverPreset) }
      }
    >
      {board.coverType === "IMAGE" && board.coverImagePath ? (
        <Image
          src={`/api/board-cover/${board.id}`}
          alt=""
          fill
          sizes="(max-width: 768px) 50vw, 25vw"
          unoptimized
          className="object-cover"
        />
      ) : (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_25%_15%,rgba(255,255,255,0.22),transparent_50%)]" />
      )}
    </div>
  );
}

export function BoardCard({
  board,
  starred = false,
  workspaceColor,
  compact = false,
}: {
  board: BoardCardData;
  starred?: boolean;
  workspaceColor?: string;
  compact?: boolean;
}) {
  return (
    <Link
      href={`/b/${board.id}`}
      className="group block rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <BoardCover
        board={board}
        className={cn(
          "transition-colors duration-200",
          compact ? "h-24" : "h-28",
        )}
      />
      <div className="mt-2 flex items-center gap-2 px-0.5">
        {workspaceColor && (
          <span
            className="size-2 shrink-0 rounded-full"
            style={{ backgroundColor: workspaceColor }}
          />
        )}
        <span className="truncate text-sm font-medium tracking-tight">
          {board.name}
        </span>
        {board.visibility === "PRIVATE" && (
          <span className="shrink-0 text-muted-foreground" title="Private board">
            <Lock className="size-3" aria-hidden="true" />
            <span className="sr-only">Private board</span>
          </span>
        )}
        {board.visibility === "PUBLIC" && (
          <span className="shrink-0 text-muted-foreground" title="Public board">
            <Globe2 className="size-3" aria-hidden="true" />
            <span className="sr-only">Public board</span>
          </span>
        )}
        {starred && (
          <Star className="ml-auto size-3.5 shrink-0 fill-amber-400 text-amber-400" />
        )}
      </div>
    </Link>
  );
}
