"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2, Save } from "lucide-react";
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
import { deleteWorkspace, updateWorkspace } from "@/features/workspaces/actions";
import { WORKSPACE_COLORS } from "@/lib/covers";
import { cn } from "@/lib/utils";

export function WorkspaceSettingsForm({
  workspaceId,
  name,
  color,
  canManage,
  isOwner,
}: {
  workspaceId: string;
  name: string;
  color: string;
  canManage: boolean;
  isOwner: boolean;
}) {
  const router = useRouter();
  const [nextName, setNextName] = useState(name);
  const [nextColor, setNextColor] = useState(color);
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
            <Label htmlFor="workspace-name">Name</Label>
            <Input
              id="workspace-name"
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
