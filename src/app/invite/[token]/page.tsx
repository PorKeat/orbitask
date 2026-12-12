import type { Metadata } from "next";
import Link from "next/link";
import { format } from "date-fns";
import {
  ArrowRight,
  Link2,
  Mail,
  ShieldCheck,
  UserRound,
  XCircle,
} from "lucide-react";

import { AuthShell } from "@/components/auth-shell";
import { WorkspaceAvatar } from "@/components/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { JoinWorkspaceButton } from "@/features/workspaces/components/join-workspace-button";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hashInviteToken, isInviteUsable } from "@/lib/invites";
import { getInviteByTokenHash } from "@/lib/queries";

type InvitePageProps = {
  params: Promise<{ token: string }>;
};

export async function generateMetadata({
  params,
}: InvitePageProps): Promise<Metadata> {
  const { token } = await params;
  const invite = await getInviteByTokenHash(hashInviteToken(token));
  if (!invite || !isInviteUsable(invite)) {
    return {
      title: "Invite unavailable · Orbitask",
      robots: { index: false, follow: false },
    };
  }

  const title = `Join ${invite.workspace.name} on Orbitask`;
  const description = `${invite.createdBy.name ?? "A teammate"} invited you to collaborate with Orbitask.`;
  const image = {
    url: `/invite/${token}/opengraph-image`,
    width: 1200,
    height: 630,
    alt: title,
  };

  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: { title, description, type: "website", images: [image] },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image.url],
    },
  };
}

export default async function InvitePage({ params }: InvitePageProps) {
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

  const emailMismatch =
    valid &&
    Boolean(invite?.email) &&
    Boolean(user?.email) &&
    invite!.email!.toLowerCase() !== user!.email!.toLowerCase();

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
            workspace admin to create a new invitation.
          </p>
          <Button asChild className="mt-6 w-full">
            <Link href="/login">Go to sign in</Link>
          </Button>
        </div>
      ) : (
        <div>
          <div className="-mx-6 -mt-6 mb-6 overflow-hidden border-b border-border/70 sm:-mx-7 sm:-mt-7">
            <div
              className="h-1.5 w-full"
              style={{ backgroundColor: invite.workspace.color }}
            />
            <div
              className="flex items-center gap-3 px-6 py-5 sm:px-7"
              style={{
                background: `linear-gradient(135deg, ${invite.workspace.color}1f, transparent 72%)`,
              }}
            >
              <WorkspaceAvatar
                name={invite.workspace.name}
                color={invite.workspace.color}
                className="size-11 rounded-xl text-sm"
              />
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-muted-foreground">
                  You&apos;re invited to join
                </p>
                <h1 className="truncate text-2xl font-semibold tracking-tight">
                  {invite.workspace.name}
                </h1>
              </div>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-muted-foreground">
            {invite.createdBy.name ?? "A workspace admin"} invited you to
            collaborate with their team on Orbitask.
          </p>

          <div className="mt-5 space-y-2.5 rounded-xl border border-border bg-muted/20 p-4 text-sm">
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
            {invite.email && (
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Mail className="size-4" />
                  For
                </span>
                <span className="truncate text-foreground">
                  {invite.email}
                </span>
              </div>
            )}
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
              <Button asChild variant="brand" className="w-full gap-2">
                <Link href={`/w/${invite.workspaceId}`}>
                  Open workspace
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
            </div>
          ) : emailMismatch ? (
            <div className="mt-6 rounded-xl border border-amber-500/20 bg-amber-500/10 p-4 text-sm leading-relaxed text-amber-800 dark:text-amber-200">
              This invitation is for <strong>{invite.email}</strong>. Sign in
              with that Keycloak account to join.
            </div>
          ) : user ? (
            <div className="mt-6 space-y-3">
              <JoinWorkspaceButton token={token} />
              <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
                Signed in as {user.email}. This invitation can only be used
                once.
              </p>
            </div>
          ) : (
            <div className="mt-6 space-y-3">
              <Button asChild variant="brand" size="lg" className="w-full gap-2">
                <Link
                  href={`/login?next=${encodeURIComponent(`/invite/${token}`)}`}
                >
                  Sign in to join
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
              <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
                You will return to this invitation after signing in with
                Keycloak.
              </p>
            </div>
          )}
        </div>
      )}
    </AuthShell>
  );
}
