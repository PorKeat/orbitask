"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { formatDistanceToNow } from "date-fns";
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
import {
  deleteArchivedCard,
  restoreCard,
} from "@/features/cards/actions";

type ArchivedCard = {
  id: string;
  title: string;
  archivedAt: Date | string | null;
  list: { title: string; archivedAt: Date | string | null };
};

export function ArchivedCardsDialog({
  cards,
  open,
  onOpenChange,
}: {
  cards: ArchivedCard[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [deleteTarget, setDeleteTarget] = useState<ArchivedCard | null>(null);

  function restore(card: ArchivedCard) {
    startTransition(async () => {
      const result = await restoreCard(card.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Card restored.");
      router.refresh();
    });
  }

  function remove() {
    if (!deleteTarget) return;
    startTransition(async () => {
      const result = await deleteArchivedCard(deleteTarget.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Card permanently deleted.");
      setDeleteTarget(null);
      router.refresh();
    });
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Archived cards</DialogTitle>
            <DialogDescription>
              Restore a card to its list, or delete it permanently.
            </DialogDescription>
          </DialogHeader>

          {cards.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No archived cards.
            </p>
          ) : (
            <div className="max-h-80 space-y-2 overflow-y-auto">
              {cards.map((card) => (
                <div
                  key={card.id}
                  className="flex items-center gap-2 rounded-lg border border-border/70 px-3 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{card.title}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {card.list.title}
                      {card.archivedAt
                        ? ` · archived ${formatDistanceToNow(
                            new Date(card.archivedAt),
                            { addSuffix: true },
                          )}`
                        : ""}
                    </p>
                    {card.list.archivedAt && (
                      <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
                        Restore the list before restoring this card.
                      </p>
                    )}
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5"
                    disabled={pending || Boolean(card.list.archivedAt)}
                    onClick={() => restore(card)}
                    aria-label={`Restore ${card.title}`}
                  >
                    <ArchiveRestore className="size-3.5" />
                    Restore
                  </Button>
                  <Button
                    variant="destructive"
                    size="icon-sm"
                    disabled={pending}
                    onClick={() => setDeleteTarget(card)}
                    aria-label={`Delete ${card.title} permanently`}
                  >
                    <Trash2 className="size-3.5" />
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
          if (!next && !pending) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Permanently delete “{deleteTarget?.title}”?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This removes the card, its comments, checklists, and attachment
              records. This cannot be undone.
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
