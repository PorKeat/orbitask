"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  Copy,
  Globe2,
  Link2,
  Loader2,
  Lock,
  UserPlus,
  Users,
} from "lucide-react";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { updateBoard } from "@/features/boards/actions";

export function BoardShareDialog({
  boardId,
  boardName,
  workspaceId,
  workspaceName,
  visibility,
  canChangeVisibility,
  open,
  onOpenChange,
  onInviteToWorkspace,
  onChangeVisibility,
}: {
  boardId: string;
  boardName: string;
  workspaceId: string;
  workspaceName: string;
  visibility: "PRIVATE" | "WORKSPACE" | "PUBLIC";
  canChangeVisibility: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onInviteToWorkspace: () => void;
  onChangeVisibility?: () => void;
}) {
  const [shareUrl, setShareUrl] = useState("");
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [publicNow, setPublicNow] = useState(visibility === "PUBLIC");
  const [confirmPublicOpen, setConfirmPublicOpen] = useState(false);
  const [pendingPublic, startPublicTransition] = useTransition();

  useEffect(() => {
    setPublicNow(visibility === "PUBLIC");
  }, [visibility]);

  useEffect(() => {
    if (!open) {
      setCopied(false);
      setConfirmPublicOpen(false);
      return;
    }
    setShareUrl(`${window.location.origin}/share/${boardId}`);
  }, [open, boardId]);

  async function copyShareUrl(url = shareUrl) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("Board link copied.");
      window.setTimeout(() => setCopied(false), 2_000);
    } catch {
      toast.error("Could not copy the board link.");
    }
  }

  function makePublicAndCopy() {
    startPublicTransition(async () => {
      const result = await updateBoard({ boardId, visibility: "PUBLIC" });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setPublicNow(true);
      setConfirmPublicOpen(false);
      toast.success("Board is public. The link can now be shared.");
      await copyShareUrl();
      router.refresh();
    });
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Share “{boardName}”</DialogTitle>
            <DialogDescription>
              Share this board with a view-only link, or invite people to the
              whole workspace.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <section className="rounded-xl border border-border/70 bg-muted/10 p-4">
              <div className="flex items-start gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-border/60 bg-background">
                  <Link2 className="size-4 text-muted-foreground" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold">Board link</p>
                    <Badge
                      variant={publicNow ? "secondary" : "outline"}
                      className="gap-1 text-[10px]"
                    >
                      {publicNow ? (
                        <Globe2 className="size-3" />
                      ) : visibility === "PRIVATE" ? (
                        <Lock className="size-3" />
                      ) : (
                        <Users className="size-3" />
                      )}
                      {publicNow
                        ? "View-only"
                        : visibility === "PRIVATE"
                          ? "Private"
                          : "Workspace"}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {publicNow
                      ? "Anyone with the link can view this board without joining the workspace."
                      : visibility === "PRIVATE"
                        ? "This board is private. Only workspace admins and its creator can open it. Make it public to create a view-only link."
                        : "Workspace members can open this board. Make it public to create a view-only link for people outside the workspace."}
                  </p>

                  {publicNow ? (
                    <div className="mt-3 flex items-center gap-2">
                      <Input
                        readOnly
                        value={shareUrl}
                        aria-label="Board share link"
                        className="h-9 font-mono text-xs"
                        onFocus={(event) => event.currentTarget.select()}
                      />
                      <Button
                        type="button"
                        size="sm"
                        className="h-9 shrink-0 gap-1.5"
                        onClick={() => copyShareUrl()}
                      >
                        {copied ? (
                          <Check className="size-3.5" />
                        ) : (
                          <Copy className="size-3.5" />
                        )}
                        {copied ? "Copied" : "Copy"}
                      </Button>
                    </div>
                  ) : canChangeVisibility ? (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 gap-1.5"
                        onClick={() => setConfirmPublicOpen(true)}
                        disabled={pendingPublic}
                      >
                        {pendingPublic ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <Globe2 className="size-3.5" />
                        )}
                        Make board public & copy link
                      </Button>
                      {onChangeVisibility && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-8"
                          onClick={() => {
                            onOpenChange(false);
                            onChangeVisibility();
                          }}
                        >
                          Change visibility
                        </Button>
                      )}
                    </div>
                  ) : (
                    <p className="mt-2 text-[11px] text-muted-foreground">
                      Ask a workspace admin to make this board public if you
                      need a view-only link.
                    </p>
                  )}
                </div>
              </div>
            </section>

            <section className="rounded-xl border border-border/70 bg-muted/10 p-4">
              <div className="flex items-start gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-border/60 bg-background">
                  <Users className="size-4 text-muted-foreground" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">Workspace invite</p>
                  <p
                    className={
                      visibility === "PRIVATE"
                        ? "mt-1 text-xs leading-relaxed text-amber-700 dark:text-amber-300"
                        : "mt-1 text-xs leading-relaxed text-muted-foreground"
                    }
                  >
                    {visibility === "PRIVATE"
                      ? `Invite people to ${workspaceName}. Private boards stay limited to workspace admins and the board creator, so choose the Admin role if they need to open this board.`
                      : `Invite people to ${workspaceName} so they can collaborate on this board and everything else in the workspace.`}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      className="h-8 gap-1.5"
                      onClick={() => onInviteToWorkspace()}
                    >
                      <UserPlus className="size-3.5" />
                      Invite to workspace
                    </Button>
                    <Button
                      asChild
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8"
                    >
                      <Link
                        href={`/w/${workspaceId}/members`}
                        onClick={() => onOpenChange(false)}
                      >
                        Manage invites
                      </Link>
                    </Button>
                  </div>
                </div>
              </div>
            </section>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={confirmPublicOpen}
        onOpenChange={setConfirmPublicOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Make this board public?</AlertDialogTitle>
            <AlertDialogDescription>
              Anyone with the board link will be able to view it, even outside
              this workspace. Workspace members keep edit access.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pendingPublic}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={pendingPublic}
              onClick={(event) => {
                event.preventDefault();
                makePublicAndCopy();
              }}
            >
              {pendingPublic && <Loader2 className="size-4 animate-spin" />}
              Make public & copy
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
