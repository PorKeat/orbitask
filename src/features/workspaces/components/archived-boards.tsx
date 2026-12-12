"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { ArchiveRestore, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { deleteBoard, restoreBoard } from "@/features/boards/actions";

type ArchivedBoard = {
  id: string;
  name: string;
  archivedAt: Date | string | null;
  _count: { lists: number; cards: number };
};

export function ArchivedBoards({
  boards,
  canManage,
}: {
  boards: ArchivedBoard[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ArchivedBoard | null>(null);
  const [, startTransition] = useTransition();

  function restore(board: ArchivedBoard) {
    setPendingId(board.id);
    startTransition(async () => {
      const result = await restoreBoard(board.id);
      setPendingId(null);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Board restored.");
      router.refresh();
    });
  }

  function remove() {
    if (!deleteTarget) return;
    setPendingId(deleteTarget.id);
    startTransition(async () => {
      const result = await deleteBoard(deleteTarget.id);
      setPendingId(null);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Board deleted.");
      setDeleteTarget(null);
      router.refresh();
    });
  }

  return (
    <section className="rounded-xl border border-border/70 bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight">
            Archived boards
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Archived boards are hidden from the sidebar, Home, and search.
          </p>
        </div>
        <span className="text-xs tabular-nums text-muted-foreground">
          {boards.length}
        </span>
      </div>

      {boards.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-border px-4 py-5 text-center text-sm text-muted-foreground">
          No archived boards.
        </p>
      ) : (
        <div className="mt-4 divide-y divide-border/60 overflow-hidden rounded-lg border border-border/70">
          {boards.map((board) => (
            <div key={board.id} className="flex items-center gap-3 px-3 py-3">
              <ArchiveRestore className="size-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{board.name}</p>
                <p className="text-xs text-muted-foreground">
                  {board._count.cards} cards · {board._count.lists} lists
                  {board.archivedAt
                    ? ` · archived ${format(new Date(board.archivedAt), "MMM d, yyyy")}`
                    : ""}
                </p>
              </div>
              {canManage && (
                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => restore(board)}
                    disabled={pendingId === board.id}
                  >
                    {pendingId === board.id ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <ArchiveRestore className="size-3.5" />
                    )}
                    Restore
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Delete ${board.name}`}
                    onClick={() => setDeleteTarget(board)}
                    disabled={pendingId === board.id}
                  >
                    <Trash2 className="size-3.5 text-destructive" />
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete “{deleteTarget?.name}” permanently?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This deletes the board, its lists, cards, checklists, attachments,
              and labels. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={Boolean(pendingId)}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={Boolean(pendingId)}
              onClick={(event) => {
                event.preventDefault();
                remove();
              }}
            >
              {pendingId && <Loader2 className="size-4 animate-spin" />}
              Delete board
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
