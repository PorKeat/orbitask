"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2, Save, Workflow } from "lucide-react";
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
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { BoardVisibilitySelect } from "@/features/boards/components/board-visibility-select";
import { deleteWorkspace, updateWorkspace } from "@/features/workspaces/actions";
import { WORKSPACE_COLORS } from "@/lib/covers";
import { cn } from "@/lib/utils";

export function WorkspaceSettingsForm({
  workspaceId,
  name,
  color,
  description,
  defaultBoardVisibility,
  defaultMethodology,
  membersCanCreateBoards,
  membersCanInvite,
  canManage,
  isOwner,
}: {
  workspaceId: string;
  name: string;
  color: string;
  description: string | null;
  defaultBoardVisibility: "PRIVATE" | "WORKSPACE" | "PUBLIC";
  defaultMethodology:
    | "KANBAN"
    | "SCRUM"
    | "SCRUMBAN"
    | "AGILE"
    | "WATERFALL"
    | "HYBRID";
  membersCanCreateBoards: boolean;
  membersCanInvite: boolean;
  canManage: boolean;
  isOwner: boolean;
}) {
  const router = useRouter();
  const [nextName, setNextName] = useState(name);
  const [nextColor, setNextColor] = useState(color);
  const [nextDescription, setNextDescription] = useState(description ?? "");
  const [nextVisibility, setNextVisibility] = useState(defaultBoardVisibility);
  const [nextMethodology, setNextMethodology] = useState(defaultMethodology);
  const [canCreateBoards, setCanCreateBoards] = useState(
    membersCanCreateBoards,
  );
  const [canInvite, setCanInvite] = useState(membersCanInvite);
  const [pending, startTransition] = useTransition();
  const [deleting, startDelete] = useTransition();

  function save() {
    if (!nextName.trim()) {
      toast.error("Workspace name cannot be empty.");
      return;
    }
    startTransition(async () => {
      const result = await updateWorkspace({
        workspaceId,
        name: nextName,
        color: nextColor,
        description: nextDescription.trim() || null,
        defaultBoardVisibility: nextVisibility,
        defaultMethodology: nextMethodology,
        membersCanCreateBoards: canCreateBoards,
        membersCanInvite: canInvite,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Workspace updated.");
      router.refresh();
    });
  }

  function remove() {
    startDelete(async () => {
      const result = await deleteWorkspace(workspaceId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Workspace deleted.");
      router.push("/");
      router.refresh();
    });
  }

  return (
    <div className="space-y-7">
      <section className="rounded-xl border border-border/70 bg-card p-5">
        <h2 className="text-base font-semibold tracking-tight">Workspace details</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          This name and color appear in the sidebar and on every board.
        </p>

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="workspace-settings-name">Name</Label>
            <Input
              id="workspace-settings-name"
              value={nextName}
              onChange={(event) => setNextName(event.target.value)}
              disabled={!canManage}
              maxLength={60}
            />
          </div>
          <div className="space-y-2">
            <Label>Color</Label>
            <div className="flex flex-wrap gap-2">
              {WORKSPACE_COLORS.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-label={`Select color ${option}`}
                  aria-pressed={nextColor === option}
                  onClick={() => setNextColor(option)}
                  disabled={!canManage}
                  className={cn(
                    "size-8 rounded-lg ring-offset-2 ring-offset-card transition-transform hover:scale-105 disabled:opacity-50",
                    nextColor === option ? "ring-2 ring-foreground" : "ring-1 ring-border",
                  )}
                  style={{ backgroundColor: option }}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="mt-5 space-y-2">
          <Label htmlFor="workspace-description">Description</Label>
          <Textarea
            id="workspace-description"
            value={nextDescription}
            onChange={(event) => setNextDescription(event.target.value)}
            disabled={!canManage}
            placeholder="What is this workspace for?"
            maxLength={500}
            rows={3}
          />
          <p className="text-xs text-muted-foreground">
            Shown on the workspace settings page to help the team align.
          </p>
        </div>

        {canManage && (
          <div className="mt-5 flex justify-end">
            <Button onClick={save} disabled={pending} className="gap-1.5">
              {pending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              Save changes
            </Button>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-border/70 bg-card p-5">
        <h2 className="text-base font-semibold tracking-tight">New board defaults</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          These apply when someone creates a board in this workspace. Existing
          boards keep their current visibility and methodology.
        </p>

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <Label id="workspace-default-visibility-label">
              Default visibility
            </Label>
            <BoardVisibilitySelect
              value={nextVisibility}
              onChange={setNextVisibility}
              workspaceName={nextName}
              labelId="workspace-default-visibility-label"
              disabled={!canManage}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="workspace-default-methodology">
              Default methodology
            </Label>
            <Select
              value={nextMethodology}
              onValueChange={(value) =>
                setNextMethodology(
                  value as
                    | "KANBAN"
                    | "SCRUM"
                    | "SCRUMBAN"
                    | "AGILE"
                    | "WATERFALL"
                    | "HYBRID",
                )
              }
              disabled={!canManage}
            >
              <SelectTrigger
                id="workspace-default-methodology"
                className="w-full"
              >
                <Workflow
                  aria-hidden
                  className="size-4 shrink-0 text-muted-foreground"
                />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="KANBAN">Kanban — continuous flow</SelectItem>
                <SelectItem value="SCRUM">Scrum — sprints and backlog</SelectItem>
                <SelectItem value="SCRUMBAN">
                  Scrumban — sprints plus WIP limits
                </SelectItem>
                <SelectItem value="AGILE">
                  Agile / XP — stories and iterations
                </SelectItem>
                <SelectItem value="WATERFALL">
                  Waterfall — phases and milestones
                </SelectItem>
                <SelectItem value="HYBRID">
                  Hybrid — board plus milestones
                </SelectItem>
              </SelectContent>
            </Select>
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              Sets the starting columns and views for new boards.
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-2 sm:grid-cols-2">
          <label className="flex items-start justify-between gap-4 rounded-lg border border-border/60 px-3 py-3">
            <span className="min-w-0">
              <span className="block text-sm font-medium">
                Members can create boards
              </span>
              <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                Turn off to restrict board creation to admins.
              </span>
            </span>
            <Switch
              checked={canCreateBoards}
              onCheckedChange={setCanCreateBoards}
              disabled={!canManage}
              aria-label="Members can create boards"
            />
          </label>
          <label className="flex items-start justify-between gap-4 rounded-lg border border-border/60 px-3 py-3">
            <span className="min-w-0">
              <span className="block text-sm font-medium">
                Members can invite people
              </span>
              <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                Members can create invite links and invite others.
              </span>
            </span>
            <Switch
              checked={canInvite}
              onCheckedChange={setCanInvite}
              disabled={!canManage}
              aria-label="Members can invite people"
            />
          </label>
        </div>

        {canManage && (
          <div className="mt-5 flex justify-end">
            <Button onClick={save} disabled={pending} className="gap-1.5">
              {pending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              Save workspace settings
            </Button>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-destructive/25 bg-destructive/5 p-5">
        <h2 className="flex items-center gap-2 text-base font-semibold tracking-tight text-destructive">
          <AlertTriangle className="size-4" />
          Danger zone
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Deleting this workspace permanently removes all of its boards, cards,
          attachments, and invites.
        </p>

        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              variant="destructive"
              className="mt-4"
              disabled={!isOwner || deleting}
            >
              {deleting && <Loader2 className="size-4 animate-spin" />}
              Delete workspace
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this workspace?</AlertDialogTitle>
              <AlertDialogDescription>
                This cannot be undone. Every board, list, card, checklist, and
                attachment will be deleted permanently.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                disabled={deleting}
                onClick={(event) => {
                  event.preventDefault();
                  remove();
                }}
              >
                {deleting && <Loader2 className="size-4 animate-spin" />}
                Delete workspace
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        {!isOwner && (
          <p className="mt-2 text-[11px] text-muted-foreground">
            Only the workspace owner can delete it.
          </p>
        )}
      </section>
    </div>
  );
}
