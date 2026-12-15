"use client";

import { useState } from "react";
import { FolderPlus } from "lucide-react";

import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { CreateWorkspaceDialog } from "@/features/workspaces/components/create-workspace-dialog";

export function EmptyWorkspaceState() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <EmptyState
        title="Create your first workspace"
        description="Workspaces hold your team's boards and members. You can add boards right after."
        action={
          <Button
            variant="brand"
            onClick={() => setOpen(true)}
            className="gap-1.5"
          >
            <FolderPlus className="size-4" />
            New workspace
          </Button>
        }
        hint="Next: add a board, then invite your team."
      />
      {open && <CreateWorkspaceDialog open onOpenChange={setOpen} />}
    </>
  );
}
