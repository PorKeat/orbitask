"use client";

import { useState } from "react";
import { FolderPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CreateWorkspaceDialog } from "@/features/workspaces/components/create-workspace-dialog";

export function EmptyWorkspaceState() {
  const [open, setOpen] = useState(false);

  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border/80 bg-card px-6 py-14 text-center">
      <h2 className="text-base font-semibold tracking-tight">
        Create your first workspace
      </h2>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">
        Workspaces hold your team&apos;s boards and members. You can add boards
        right after.
      </p>
      <Button onClick={() => setOpen(true)} className="mt-5 gap-1.5">
        <FolderPlus className="size-4" />
        New workspace
      </Button>
      <p className="mt-3 text-[11px] text-muted-foreground">
        Next: add a board, then invite your team.
      </p>
      <CreateWorkspaceDialog open={open} onOpenChange={setOpen} />
    </div>
  );
}
