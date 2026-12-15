"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { BoardRole } from "@prisma/client";
import {
  Check,
  Copy,
  Globe2,
  Link2,
  Loader2,
  Lock,
  RefreshCw,
  Trash2,
  UserCog,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { UserAvatar } from "@/components/user-avatar";
import { updateBoard } from "@/features/boards/actions";
import {
  createBoardInvite,
  getBoardSharing,
  removeBoardMember,
  revokeBoardInvite,
  type BoardCollaborator,
  type BoardPendingInvite,
} from "@/features/boards/collaborator-actions";
import { BOARD_ROLE_OPTIONS, boardRoleLabel } from "@/lib/board-roles";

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
  const [boardRole, setBoardRole] = useState<BoardRole>("VIEWER");
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [generating, startGenerate] = useTransition();
  const [sharingPending, startSharingAction] = useTransition();
  const [sharing, setSharing] = useState<{
    collaborators: BoardCollaborator[];
    invites: BoardPendingInvite[];
  } | null>(null);
  const [sharingLoading, setSharingLoading] = useState(false);

  useEffect(() => {
    setPublicNow(visibility === "PUBLIC");
  }, [visibility]);

  useEffect(() => {
    if (!open) {
      setCopied(false);
      setConfirmPublicOpen(false);
      setInviteLink(null);
      return;
    }
    setShareUrl(`${window.location.origin}/share/${boardId}`);
  }, [open, boardId]);

  async function refreshSharing() {
    if (!canChangeVisibility) return;
    setSharingLoading(true);
    try {
      const result = await getBoardSharing(boardId);
      setSharing(result.ok ? result.data : null);
    } finally {
      setSharingLoading(false);
    }
  }

  useEffect(() => {
    if (!open || !canChangeVisibility) {
      setSharing(null);
      return;
    }
    let active = true;
    setSharingLoading(true);
    getBoardSharing(boardId)
      .then((result) => {
        if (active) setSharing(result.ok ? result.data : null);
      })
      .finally(() => {
        if (active) setSharingLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, boardId, canChangeVisibility]);

  function generateBoardInvite() {
    startGenerate(async () => {
      const result = await createBoardInvite({ boardId, role: boardRole });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setInviteLink(`${window.location.origin}${result.data.url}`);
      toast.success(
        `${boardRoleLabel(result.data.role)} invite link created. Copy it now — it is shown once.`,
      );
      await refreshSharing();
    });
  }

  function revokeInvite(inviteId: string) {
    startSharingAction(async () => {
      const result = await revokeBoardInvite(inviteId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Board invite revoked.");
      await refreshSharing();
    });
  }

  function removeCollaborator(userId: string) {
    startSharingAction(async () => {
      const result = await removeBoardMember({ boardId, userId });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Board collaborator removed.");
      await refreshSharing();
    });
  }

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

  async function copyBoardInviteLink() {
    if (!inviteLink) return;
    try {
      await navigator.clipboard.writeText(inviteLink);
      toast.success("Board invite link copied.");
    } catch {
      toast.error("Could not copy the board invite link.");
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
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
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
                        ? "This board is private. Only workspace admins, its creator, and invited board collaborators can open it. Make it public to create a view-only link."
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
                  <UserCog className="size-4 text-muted-foreground" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">Board invite</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    Invite someone to only this board. They get the board role
                    you choose and do not join the workspace.
                  </p>

                  {canChangeVisibility ? (
                    <>
                      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                        <Select
                          value={boardRole}
                          onValueChange={(value) =>
                            setBoardRole(value as BoardRole)
                          }
                        >
                          <SelectTrigger
                            aria-label="Board role"
                            className="h-9 w-full sm:w-40"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {BOARD_ROLE_OPTIONS.map((option) => (
                              <SelectItem key={option.value} value={option.value}>
                                {option.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Button
                          type="button"
                          size="sm"
                          className="h-9 gap-1.5"
                          onClick={generateBoardInvite}
                          disabled={generating}
                        >
                          {generating ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            <UserPlus className="size-3.5" />
                          )}
                          Generate invite link
                        </Button>
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                        {BOARD_ROLE_OPTIONS.find(
                          (option) => option.value === boardRole,
                        )?.description}
                      </p>

                      {inviteLink && (
                        <div className="mt-3 flex items-center gap-2">
                          <Input
                            readOnly
                            value={inviteLink}
                            aria-label="Board invite link"
                            className="h-9 font-mono text-xs"
                            onFocus={(event) => event.currentTarget.select()}
                          />
                          <Button
                            type="button"
                            size="sm"
                            className="h-9 shrink-0 gap-1.5"
                            onClick={copyBoardInviteLink}
                          >
                            <Copy className="size-3.5" />
                            Copy
                          </Button>
                        </div>
                      )}

                      <div className="mt-4 space-y-2 border-t border-border/60 pt-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-medium">
                            Collaborators &amp; pending invites
                          </p>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            aria-label="Refresh board collaborators"
                            onClick={refreshSharing}
                            disabled={sharingLoading || sharingPending}
                          >
                            <RefreshCw
                              className={
                                sharingLoading ? "size-3 animate-spin" : "size-3"
                              }
                            />
                          </Button>
                        </div>

                        {sharingLoading && !sharing ? (
                          <p className="text-[11px] text-muted-foreground">
                            Loading collaborators…
                          </p>
                        ) : (
                          <>
                            {sharing?.collaborators.length ? (
                              sharing.collaborators.map((collaborator) => (
                                <div
                                  key={collaborator.id}
                                  className="flex items-center gap-2 rounded-lg border border-border/60 bg-background/60 p-2"
                                >
                                  <UserAvatar
                                    name={collaborator.user.name}
                                    image={collaborator.user.image}
                                    size="sm"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate text-xs font-medium">
                                      {collaborator.user.name ?? "Collaborator"}
                                    </p>
                                    <p className="truncate text-[11px] text-muted-foreground">
                                      {collaborator.user.email ?? "Board-only access"}
                                    </p>
                                  </div>
                                  <Badge
                                    variant="outline"
                                    className="shrink-0 text-[10px]"
                                  >
                                    {boardRoleLabel(collaborator.role)}
                                  </Badge>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-xs"
                                    aria-label={`Remove ${collaborator.user.name ?? "collaborator"} from board`}
                                    onClick={() =>
                                      removeCollaborator(collaborator.user.id)
                                    }
                                    disabled={sharingPending}
                                  >
                                    <Trash2 className="size-3 text-muted-foreground" />
                                  </Button>
                                </div>
                              ))
                            ) : (
                              <p className="text-[11px] text-muted-foreground">
                                No board-only collaborators yet.
                              </p>
                            )}

                            {sharing?.invites.length
                              ? sharing.invites.map((invite) => (
                                  <div
                                    key={invite.id}
                                    className="flex items-center gap-2 rounded-lg border border-dashed border-border/70 bg-background/40 p-2"
                                  >
                                    <div className="min-w-0 flex-1">
                                      <p className="truncate text-xs font-medium">
                                        {invite.inviteeName ??
                                          invite.email ??
                                          "Board invite link"}
                                      </p>
                                      <p className="truncate text-[11px] text-muted-foreground">
                                        {boardRoleLabel(invite.role)} · expires{" "}
                                        {new Date(
                                          invite.expiresAt,
                                        ).toLocaleDateString(undefined, {
                                          month: "short",
                                          day: "numeric",
                                        })}
                                      </p>
                                    </div>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon-xs"
                                      aria-label="Revoke board invite"
                                      onClick={() => revokeInvite(invite.id)}
                                      disabled={sharingPending}
                                    >
                                      <Trash2 className="size-3 text-muted-foreground" />
                                    </Button>
                                  </div>
                                ))
                              : null}
                          </>
                        )}
                      </div>
                    </>
                  ) : (
                    <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                      Only workspace admins and the workspace owner can invite
                      board collaborators.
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
