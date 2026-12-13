"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2, UserPlus } from "lucide-react";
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
import { InviteDialog } from "@/features/workspaces/components/invite-dialog";
import { revokeWorkspaceInvite } from "@/features/workspaces/actions";

export function InviteButton({
  workspaceId,
  workspaceName,
  canManage,
  canInviteAdmins = true,
}: {
  workspaceId: string;
  workspaceName: string;
  canManage: boolean;
  canInviteAdmins?: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        onClick={() => setOpen(true)}
        disabled={!canManage}
        className="gap-1.5"
        title={canManage ? "Invite people" : "Only admins can invite"}
      >
        <UserPlus className="size-4" />
        Invite people
      </Button>
      <InviteDialog
        workspaceId={workspaceId}
        workspaceName={workspaceName}
        open={open}
        onOpenChange={setOpen}
        canInviteAdmins={canInviteAdmins}
      />
    </>
  );
}

export function RevokeInviteButton({ inviteId }: { inviteId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <>
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label="Revoke invite"
        onClick={() => setOpen(true)}
        disabled={pending}
      >
        {pending ? (
          <Loader2 className="size-3.5 animate-spin" />
        ) : (
          <Trash2 className="size-3.5 text-muted-foreground" />
        )}
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revoke this invite link?</AlertDialogTitle>
            <AlertDialogDescription>
              The link will stop working immediately. Anyone who already joined
              keeps their access.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={(event) => {
                event.preventDefault();
                startTransition(async () => {
                  const result = await revokeWorkspaceInvite(inviteId);
                  if (!result.ok) {
                    toast.error(result.error);
                    return;
                  }
                  toast.success("Invite revoked.");
                  setOpen(false);
                  router.refresh();
                });
              }}
            >
              Revoke
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
