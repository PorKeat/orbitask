"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { deleteList, restoreList } from "@/features/lists/actions";

type ArchivedList = {
  id: string;
  title: string;
  color: string | null;
  archivedAt: Date | string | null;
  _count: { cards: number };
};

export function ArchivedListsDialog({
  lists,
  open,
  onOpenChange,
}: {
  lists: ArchivedList[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [deleteTarget, setDeleteTarget] = useState<ArchivedList | null>(null);

  function restore(list: ArchivedList) {
    startTransition(async () => {
      const result = await restoreList(list.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("List restored.");
      router.refresh();
    });
  }

  function remove() {
    if (!deleteTarget) return;
    startTransition(async () => {
      const result = await deleteList(deleteTarget.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("List permanently deleted.");
      setDeleteTarget(null);
      router.refresh();
    });
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Archived lists</DialogTitle>
            <DialogDescription>
              Restore a list with its cards, or delete it permanently.
            </DialogDescription>
          </DialogHeader>

          {lists.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No archived lists.
            </p>
          ) : (
            <div className="max-h-80 space-y-2 overflow-y-auto">
              {lists.map((list) => (
                <div
                  key={list.id}
                  className="flex items-center gap-2 rounded-lg border border-border/70 px-3 py-2.5"
                >
                  {list.color && (
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: list.color }}
                      aria-hidden="true"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {list.title}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {list._count.cards}{" "}
                      {list._count.cards === 1 ? "card" : "cards"}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5"
                    disabled={pending}
                    onClick={() => restore(list)}
                  >
                    <ArchiveRestore className="size-3.5" />
                    Restore
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Delete ${list.title} permanently`}
                    disabled={pending}
                    onClick={() => setDeleteTarget(list)}
                  >
                    <Trash2 className="size-3.5 text-muted-foreground" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(next) => {
          if (!next) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete “{deleteTarget?.title}” permanently?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This deletes the list and all of its cards. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={(event) => {
                event.preventDefault();
                remove();
              }}
            >
              {pending && <Loader2 className="size-4 animate-spin" />}
              Delete permanently
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
