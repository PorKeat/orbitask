"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ImagePlus,
  Loader2,
  Save,
  Trash2,
  Workflow,
} from "lucide-react";
import { toast } from "sonner";

import { WorkspaceAvatar } from "@/components/user-avatar";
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
import { ColorPicker } from "@/components/ui/color-picker";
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
import { deleteWorkspace, removeWorkspaceLogo, updateWorkspace } from "@/features/workspaces/actions";
import { WORKSPACE_COLORS } from "@/lib/covers";
import { workspaceLogoUrl } from "@/lib/workspace-logo";

export function WorkspaceSettingsForm({
  workspaceId,
  name,
  color,
  logoImagePath,
  description,
  defaultBoardVisibility,
  defaultMethodology,
  membersCanCreateBoards,
  membersCanInvite,
  canManage,
}: {
  workspaceId: string;
  name: string;
  color: string;
  logoImagePath: string | null;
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
  const [logoUploading, setLogoUploading] = useState(false);
  const [removingLogo, startRemoveLogo] = useTransition();
  const logoInputRef = useRef<HTMLInputElement>(null);
  const logoImage = workspaceLogoUrl({ id: workspaceId, logoImagePath });

  async function uploadLogo(file: File) {
    setLogoUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("workspaceId", workspaceId);
      const response = await fetch("/api/workspace-logo", {
        method: "POST",
        body: form,
      });
      const payload = (await response.json().catch(() => null)) as
        | { error?: string }
        | null;
      if (!response.ok) {
        throw new Error(payload?.error ?? "Logo upload failed.");
      }
      toast.success("Workspace logo updated.");
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Logo upload failed.",
      );
    } finally {
      setLogoUploading(false);
    }
  }

  function removeLogo() {
    startRemoveLogo(async () => {
      const result = await removeWorkspaceLogo(workspaceId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Workspace logo removed.");
      router.refresh();
    });
  }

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

  return (
    <div className="space-y-7">
      <section className="rounded-xl border border-border/70 bg-card p-5">
        <h2 className="text-base font-semibold tracking-tight">Workspace details</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          This name, logo, and color appear in the sidebar and across the
          workspace.
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-4 rounded-xl border border-border/60 bg-muted/20 p-3">
          <WorkspaceAvatar
            name={nextName || name}
            color={nextColor}
            image={logoImage}
            className="size-14 rounded-xl text-lg"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">Workspace logo</p>
            <p className="text-xs text-muted-foreground">
              Upload a PNG, JPG, WebP, or GIF. The full logo is shown without
              cropping. Without a logo, the workspace initial and color are
              used.
            </p>
            {canManage && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={() => logoInputRef.current?.click()}
                  disabled={logoUploading || removingLogo}
                >
                  {logoUploading ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <ImagePlus className="size-3.5" />
                  )}
                  {logoImage ? "Replace logo" : "Upload logo"}
                </Button>
                {logoImage && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="gap-1.5 text-muted-foreground"
                    onClick={removeLogo}
                    disabled={logoUploading || removingLogo}
                  >
                    {removingLogo ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="size-3.5" />
                    )}
                    Remove
                  </Button>
                )}
                <input
                  ref={logoInputRef}
                  id="workspace-logo-input"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="sr-only"
                  aria-label="Workspace logo file"
                  disabled={logoUploading}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void uploadLogo(file);
                    event.target.value = "";
                  }}
                />
              </div>
            )}
          </div>
        </div>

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
            <ColorPicker
              value={nextColor}
              onChange={setNextColor}
              presets={WORKSPACE_COLORS}
              disabled={!canManage}
            />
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


    </div>
  );
}


export function WorkspaceDangerZone({
  workspaceId,
  isOwner,
}: {
  workspaceId: string;
  isOwner: boolean;
}) {
  const router = useRouter();
  const [deleting, startDelete] = useTransition();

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
  );
}
