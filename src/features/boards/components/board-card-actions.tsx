"use client";

import { useState, useTransition } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArrowUpRight,
  Loader2,
  MoreHorizontal,
  Palette,
  Pencil,
  Star,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { BoardCardData } from "@/features/boards/components/board-card";
import { toggleBoardStar, updateBoard } from "@/features/boards/actions";
import { cn } from "@/lib/utils";

const BoardCoverDialog = dynamic(() =>
  import("@/features/boards/components/board-settings").then(
    (module) => module.BoardCoverDialog,
  ),
);
const ArchiveBoardDialog = dynamic(() =>
  import("@/features/boards/components/board-settings").then(
    (module) => module.ArchiveBoardDialog,
  ),
);
const DeleteBoardDialog = dynamic(() =>
  import("@/features/boards/components/board-settings").then(
    (module) => module.DeleteBoardDialog,
  ),
);

export function BoardCardActions({
  board,
  workspaceId,
  canManage,
  starred,
}: {
  board: Pick<BoardCardData, "id" | "name" | "coverPreset">;
  workspaceId: string;
  canManage: boolean;
  starred: boolean;
}) {
  const router = useRouter();
  const [renameOpen, setRenameOpen] = useState(false);
  const [name, setName] = useState(board.name);
  const [renamePending, startRenameTransition] = useTransition();
  const [coverOpen, setCoverOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [isStarred, setIsStarred] = useState(starred);
  const [starPending, startStarTransition] = useTransition();

  function beginRename() {
    setName(board.name);
    setRenameOpen(true);
  }

  function saveName() {
    const next = name.trim();
    if (!next || renamePending) return;
    if (next === board.name) {
      setRenameOpen(false);
      return;
    }
    startRenameTransition(async () => {
      const result = await updateBoard({ boardId: board.id, name: next });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Board renamed.");
      setRenameOpen(false);
      router.refresh();
    });
  }

  function toggleStar() {
    const next = !isStarred;
    setIsStarred(next);
    startStarTransition(async () => {
      const result = await toggleBoardStar(board.id);
      if (!result.ok) {
        setIsStarred(!next);
        toast.error(result.error);
        return;
      }
      setIsStarred(result.data.starred);
      router.refresh();
    });
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="secondary"
            size="icon-sm"
            className={cn(
              "size-7 rounded-md border border-border/60 bg-background/80 text-foreground shadow-sm backdrop-blur-sm transition-colors hover:bg-background",
            )}
            aria-label={`Board actions for ${board.name}`}
            title="Board actions"
          >
            {starPending ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <MoreHorizontal className="size-4" />
            )}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuLabel className="truncate">
            {board.name}
          </DropdownMenuLabel>
          <DropdownMenuItem asChild>
            <Link href={`/b/${board.id}`}>
              <ArrowUpRight className="size-4" />
              Open board
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem disabled={starPending} onSelect={toggleStar}>
            <Star
              className={cn(
                "size-4",
                isStarred && "fill-amber-400 text-amber-400",
              )}
            />
            {isStarred ? "Unstar board" : "Star board"}
          </DropdownMenuItem>
          {canManage && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={beginRename}>
                <Pencil className="size-4" />
                Rename board
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setCoverOpen(true)}>
                <Palette className="size-4" />
                Change board background
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setArchiveOpen(true)}>
                <Archive className="size-4" />
                Archive board
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                onSelect={() => setDeleteOpen(true)}
              >
                <Trash2 className="size-4" />
                Delete board
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {renameOpen && (
        <Dialog open onOpenChange={setRenameOpen}>
          <DialogContent className="sm:max-w-sm">
            <DialogHeader>
              <DialogTitle>Rename board</DialogTitle>
              <DialogDescription>
                Give “{board.name}” a clearer name.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              <Label htmlFor={`rename-board-${board.id}`}>Board name</Label>
              <Input
                id={`rename-board-${board.id}`}
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={80}
                autoFocus
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    saveName();
                  }
                  if (event.key === "Escape") setRenameOpen(false);
                }}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setRenameOpen(false)}
                disabled={renamePending}
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={saveName}
                disabled={!name.trim() || renamePending}
                className="min-w-24"
              >
                {renamePending && <Loader2 className="size-4 animate-spin" />}
                Save
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {canManage && coverOpen && (
        <BoardCoverDialog
          boardId={board.id}
          coverPreset={board.coverPreset}
          open
          onOpenChange={setCoverOpen}
        />
      )}
      {canManage && archiveOpen && (
        <ArchiveBoardDialog
          boardId={board.id}
          boardName={board.name}
          workspaceId={workspaceId}
          open
          onOpenChange={setArchiveOpen}
        />
      )}
      {canManage && deleteOpen && (
        <DeleteBoardDialog
          boardId={board.id}
          boardName={board.name}
          workspaceId={workspaceId}
          open
          onOpenChange={setDeleteOpen}
        />
      )}
    </>
  );
}
