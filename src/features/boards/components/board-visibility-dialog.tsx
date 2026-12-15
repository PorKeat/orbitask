"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { BoardVisibility } from "@prisma/client";
import { Copy, Loader2 } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateBoard } from "@/features/boards/actions";
import { BoardVisibilitySelect } from "@/features/boards/components/board-visibility-select";

export function BoardVisibilityDialog({
  boardId,
  visibility,
  workspaceName,
  open,
  onOpenChange,
}: {
  boardId: string;
  visibility: BoardVisibility;
  workspaceName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [value, setValue] = useState<BoardVisibility>(visibility);
  const [publicUrl, setPublicUrl] = useState("");
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;
    setValue(visibility);
    setPublicUrl(`${window.location.origin}/share/${boardId}`);
  }, [open, visibility, boardId]);

  function save() {
    startTransition(async () => {
      const result = await updateBoard({ boardId, visibility: value });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Board visibility updated.");
      onOpenChange(false);
      router.refresh();
    });
  }

  async function copyPublicLink() {
    try {
      await navigator.clipboard.writeText(publicUrl);
      toast.success("Public link copied.");
    } catch {
      toast.error("Could not copy the link.");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Board visibility</DialogTitle>
          <DialogDescription>
            Choose who can see this board. You can change this at any time.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <Label id="board-visibility-dialog-label">Visibility</Label>
          <BoardVisibilitySelect
            value={value}
            onChange={setValue}
            workspaceName={workspaceName}
            labelId="board-visibility-dialog-label"
            disabled={pending}
          />
        </div>

        {value === "PUBLIC" && (
          <div className="rounded-lg border border-border/70 bg-muted/20 p-3">
            <Label htmlFor="public-board-link">Public link</Label>
            <div className="mt-1.5 flex gap-2">
              <Input
                id="public-board-link"
                readOnly
                value={publicUrl}
                className="h-9 font-mono text-xs"
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={copyPublicLink}
                aria-label="Copy public link"
              >
                <Copy className="size-4" />
              </Button>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              {visibility === "PUBLIC"
                ? "Anyone with this link can view the board read-only, even if they are not in the workspace."
                : "Save to enable this link. Anyone with it will be able to view the board read-only."}
            </p>
          </div>
        )}

        <DialogFooter>
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={pending}
          >
            Cancel
          </Button>
          <Button onClick={save} disabled={pending || value === visibility}>
            {pending && <Loader2 className="size-4 animate-spin" />}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
