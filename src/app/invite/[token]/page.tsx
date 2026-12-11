import Link from "next/link";
import { format } from "date-fns";
import { ArrowRight, Link2, ShieldCheck, UserRound, XCircle } from "lucide-react";

import { AuthShell } from "@/components/auth-shell";
import { WorkspaceAvatar } from "@/components/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { JoinWorkspaceButton } from "@/features/workspaces/components/join-workspace-button";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hashInviteToken, isInviteUsable } from "@/lib/invites";
import { getInviteByTokenHash } from "@/lib/queries";

export default async function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const invite = await getInviteByTokenHash(hashInviteToken(token));
  const valid = invite ? isInviteUsable(invite) : false;
  const user = await getCurrentUser();

  let alreadyMember = false;
  if (valid && invite && user) {
    const membership = await prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId: invite.workspaceId,
          userId: user.id,
        },
      },
    });
    alreadyMember = Boolean(membership);
  }

  return (
    <AuthShell>
      {!invite || !valid ? (
        <div className="text-center">
          <XCircle className="mx-auto size-8 text-rose-600 dark:text-rose-400" />
          <h1 className="mt-3 text-xl font-semibold tracking-tight">
            Invite unavailable
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
            This link is invalid, has already been used, or has expired. Ask a
            workspace admin to generate a new one.
          </p>
          <Button asChild className="mt-6 w-full">
            <Link href="/login">Go to sign in</Link>
          </Button>
        </div>
      ) : (
        <div>
          <div className="flex items-center gap-3">
            <WorkspaceAvatar
              name={invite.workspace.name}
              color={invite.workspace.color}
              className="size-10 rounded-lg text-sm"
            />
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground">
                You are invited to
              </p>
              <h1 className="truncate text-xl font-semibold tracking-tight">
                {invite.workspace.name}
              </h1>
            </div>
          </div>

          <div className="mt-6 space-y-2.5 rounded-lg border border-border bg-muted/25 p-4 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-muted-foreground">
                <UserRound className="size-4" />
                Role
              </span>
              <Badge variant="secondary" className="capitalize">
                {invite.role.toLowerCase()}
              </Badge>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-muted-foreground">
                <Link2 className="size-4" />
                Invited by
              </span>
              <span className="truncate text-foreground">
                {invite.createdBy.name ?? "A workspace admin"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-muted-foreground">
                <ShieldCheck className="size-4" />
                Expires
              </span>
              <span className="text-foreground">
                {format(invite.expiresAt, "MMM d, yyyy")}
              </span>
            </div>
          </div>

          {alreadyMember ? (
            <div className="mt-6">
              <p className="mb-3 text-center text-sm text-muted-foreground">
                You are already a member of this workspace.
              </p>
              <Button asChild className="w-full gap-2">
                <Link href={`/w/${invite.workspaceId}`}>
                  Open workspace
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
            </div>
          ) : user ? (
            <div className="mt-6 space-y-3">
              <JoinWorkspaceButton token={token} />
              <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
                Signed in as {user.email}. This link can only be used once.
              </p>
            </div>
          ) : (
            <div className="mt-6 space-y-3">
              <Button asChild size="lg" className="w-full gap-2">
                <Link
                  href={`/login?next=${encodeURIComponent(`/invite/${token}`)}`}
                >
                  Sign in to join
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
              <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
                You will return to this invite after signing in with Keycloak.
              </p>
            </div>
          )}
        </div>
      )}
    </AuthShell>
  );
}
