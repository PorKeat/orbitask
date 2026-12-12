"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Loader2 } from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createBoard } from "@/features/boards/actions";
import type { WorkspaceOption } from "@/lib/types";

export function CreateBoardDialog({
  open,
  onOpenChange,
  workspaces,
  defaultWorkspaceId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaces: WorkspaceOption[];
  defaultWorkspaceId?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState("");
  const [workspaceId, setWorkspaceId] = useState(
    defaultWorkspaceId ?? workspaces[0]?.id ?? "",
  );
  const [methodology, setMethodology] = useState("KANBAN");

  useEffect(() => {
    if (!open) return;
    setName("");
    setWorkspaceId(defaultWorkspaceId ?? workspaces[0]?.id ?? "");
    setMethodology("KANBAN");
  }, [open, defaultWorkspaceId, workspaces]);

  function submit() {
    if (!name.trim()) {
      toast.error("Give your board a name.");
      return;
    }
    if (!workspaceId) {
      toast.error("Create a workspace first.");
      return;
    }
    startTransition(async () => {
      const result = await createBoard({
        workspaceId,
        name,
        coverPreset: "orbit",
        methodology: methodology as
          | "KANBAN"
          | "SCRUM"
          | "SCRUMBAN"
          | "AGILE"
          | "WATERFALL"
          | "HYBRID",
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Board created.");
      onOpenChange(false);
      router.push(`/b/${result.data.boardId}`);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Create a board</DialogTitle>
          <DialogDescription>
            Boards keep your team&apos;s work moving. You can change everything
            later.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="board-name">Board name</Label>
            <Input
              id="board-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Website launch"
              maxLength={80}
              autoFocus
              onKeyDown={(event) => {
                if (event.key === "Enter") submit();
              }}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="board-methodology">Methodology</Label>
            <Select value={methodology} onValueChange={setMethodology}>
              <SelectTrigger id="board-methodology" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="KANBAN">Kanban — continuous flow</SelectItem>
                <SelectItem value="SCRUM">Scrum — sprints and backlog</SelectItem>
                <SelectItem value="SCRUMBAN">Scrumban — sprints plus WIP limits</SelectItem>
                <SelectItem value="AGILE">Agile / XP — stories and iterations</SelectItem>
                <SelectItem value="WATERFALL">Waterfall — phases and milestones</SelectItem>
                <SelectItem value="HYBRID">Hybrid — board plus milestones</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="board-workspace">Workspace</Label>
            <Select value={workspaceId} onValueChange={setWorkspaceId}>
              <SelectTrigger id="board-workspace" className="w-full">
                <SelectValue placeholder="Choose a workspace" />
              </SelectTrigger>
              <SelectContent>
                {workspaces.map((workspace) => (
                  <SelectItem key={workspace.id} value={workspace.id}>
                    <span
                      className="size-2.5 rounded-sm"
                      style={{ backgroundColor: workspace.color }}
                    />
                    {workspace.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={pending}
          >
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending || !workspaces.length}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : <ArrowUpRight className="size-4" />}
            Create board
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
