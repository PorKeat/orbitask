"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Role } from "@prisma/client";
import {
  Crown,
  Loader2,
  MoreHorizontal,
  ShieldCheck,
  Trash2,
  UserCog,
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
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  removeWorkspaceMember,
  transferWorkspaceOwnership,
  updateWorkspaceMemberRole,
} from "@/features/workspaces/actions";

export function MemberActions({
  workspaceId,
  userId,
  memberName,
  targetRole,
  currentRole,
  isSelf,
}: {
  workspaceId: string;
  userId: string;
  memberName: string | null;
  targetRole: Role;
  currentRole: Role;
  isSelf: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [removeOpen, setRemoveOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);

  const canTransfer =
    currentRole === "OWNER" && targetRole !== "OWNER" && !isSelf;
  const canChangeRole = currentRole === "OWNER" && targetRole !== "OWNER" && !isSelf;
  const canRemove =
    !isSelf &&
    targetRole !== "OWNER" &&
    (currentRole === "OWNER" ||
      (currentRole === "ADMIN" && targetRole === "MEMBER"));

  if (!canTransfer && !canChangeRole && !canRemove) return null;

  function transferOwnership() {
    startTransition(async () => {
      const result = await transferWorkspaceOwnership({
        workspaceId,
        userId,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Ownership transferred.");
      setTransferOpen(false);
      router.refresh();
    });
  }

  function changeRole(role: "ADMIN" | "MEMBER") {
    startTransition(async () => {
      const result = await updateWorkspaceMemberRole({
        workspaceId,
        userId,
        role,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Role updated.");
      router.refresh();
    });
  }

  function remove() {
    startTransition(async () => {
      const result = await removeWorkspaceMember({ workspaceId, userId });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Member removed.");
      setRemoveOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Manage ${memberName ?? "member"}`}
            disabled={pending}
          >
            {pending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <MoreHorizontal className="size-4" />
            )}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuLabel>Member actions</DropdownMenuLabel>
          {canTransfer && (
            <>
              <DropdownMenuItem onSelect={() => setTransferOpen(true)}>
                <Crown className="size-4" />
                Make owner
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          )}
          {canChangeRole && (
            <>
              <DropdownMenuItem
                disabled={targetRole === "ADMIN"}
                onSelect={() => changeRole("ADMIN")}
              >
                <UserCog className="size-4" />
                Make admin
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={targetRole === "MEMBER"}
                onSelect={() => changeRole("MEMBER")}
              >
                <ShieldCheck className="size-4" />
                Make member
              </DropdownMenuItem>
            </>
          )}
          {canChangeRole && canRemove && <DropdownMenuSeparator />}
          {canRemove && (
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => setRemoveOpen(true)}
            >
              <Trash2 className="size-4" />
              Remove from workspace
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={transferOpen} onOpenChange={setTransferOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Make {memberName ?? "this member"} the owner?
            </AlertDialogTitle>
            <AlertDialogDescription>
              They will gain full control of this workspace, including
              deleting it and managing every member. You will become an admin.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={(event) => {
                event.preventDefault();
                transferOwnership();
              }}
            >
              {pending && <Loader2 className="size-4 animate-spin" />}
              Transfer ownership
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={removeOpen} onOpenChange={setRemoveOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Remove {memberName ?? "this member"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              They will immediately lose access to every board in this
              workspace. Their cards and comments stay intact.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={(event) => {
                event.preventDefault();
                remove();
              }}
            >
              {pending && <Loader2 className="size-4 animate-spin" />}
              Remove member
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
