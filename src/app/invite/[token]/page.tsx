import type { Metadata } from "next";
import Link from "next/link";
import { format } from "date-fns";
import {
  ArrowRight,
  CheckCircle2,
  Link2,
  Mail,
  ShieldCheck,
  Sparkles,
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
import { inviteLogoDataUrl } from "@/lib/invite-logo";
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
  const version = [
    invite.workspace.logoImagePath ?? "no-logo",
    invite.workspace.name,
    invite.workspace.color,
    invite.role,
  ].join(":");
  const image = {
    url: `/invite/${token}/opengraph-image?v=${encodeURIComponent(version)}`,
    width: 1200,
    height: 630,
    alt: title,
  };

  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: {
      title,
      description,
      type: "website",
      siteName: "Orbitask",
      locale: "en_US",
      images: [image],
    },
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

  const logo =
    valid && invite
      ? await inviteLogoDataUrl(invite.workspace.logoImagePath)
      : null;

  return (
    <AuthShell showIcon={false}>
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
          <div className="-mx-6 -mt-6 mb-6 overflow-hidden border-b border-border/60 sm:-mx-8 sm:-mt-8">
            <div
              className="relative isolate overflow-hidden px-6 pb-6 pt-7 sm:px-8 sm:pt-8"
              style={{
                background: `linear-gradient(180deg, ${invite.workspace.color}18 0%, transparent 100%)`,
              }}
            >
              <div
                aria-hidden
                className="pointer-events-none absolute -top-24 -right-20 size-64 rounded-full opacity-25 blur-3xl"
                style={{ backgroundColor: invite.workspace.color }}
              />
              <div className="flex items-start gap-4">
                <WorkspaceAvatar
                  name={invite.workspace.name}
                  color={invite.workspace.color}
                  image={logo}
                  className="size-14 rounded-2xl text-lg shadow-lg ring-1 ring-white/50"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-background/70 px-2.5 py-1 text-[10px] font-semibold text-muted-foreground backdrop-blur">
                      <Sparkles className="size-3 text-brand" />
                      Workspace invitation
                    </span>
                    <span className="rounded-full border border-border/60 bg-background/70 px-2.5 py-1 text-[10px] font-medium capitalize text-muted-foreground">
                      {invite.role.toLowerCase()}
                    </span>
                  </div>
                  <p className="mt-3 text-[11px] font-medium text-muted-foreground">
                    You&apos;re invited to join
                  </p>
                  <h1 className="mt-1 text-[26px] leading-tight font-semibold tracking-tight">
                    {invite.workspace.name}
                  </h1>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                    {invite.createdBy.name ?? "A workspace admin"} invited you
                    to collaborate.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-border/70 bg-background/55">
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="flex items-center gap-2.5 text-sm text-muted-foreground">
                <span className="grid size-7 place-items-center rounded-lg bg-muted/70">
                  <UserRound className="size-3.5" />
                </span>
                Role
              </span>
              <Badge variant="secondary" className="capitalize">
                {invite.role.toLowerCase()}
              </Badge>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-border/60 px-4 py-3">
              <span className="flex items-center gap-2.5 text-sm text-muted-foreground">
                <span className="grid size-7 place-items-center rounded-lg bg-muted/70">
                  <Link2 className="size-3.5" />
                </span>
                Invited by
              </span>
              <span className="truncate text-sm font-medium text-foreground">
                {invite.createdBy.name ?? "A workspace admin"}
              </span>
            </div>
            {invite.email && (
              <div className="flex items-center justify-between gap-3 border-t border-border/60 px-4 py-3">
                <span className="flex items-center gap-2.5 text-sm text-muted-foreground">
                  <span className="grid size-7 place-items-center rounded-lg bg-muted/70">
                    <Mail className="size-3.5" />
                  </span>
                  For
                </span>
                <span className="truncate text-sm font-medium text-foreground">
                  {invite.email}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between gap-3 border-t border-border/60 px-4 py-3">
              <span className="flex items-center gap-2.5 text-sm text-muted-foreground">
                <span className="grid size-7 place-items-center rounded-lg bg-muted/70">
                  <ShieldCheck className="size-3.5" />
                </span>
                Expires
              </span>
              <span className="text-sm font-medium text-foreground">
                {format(invite.expiresAt, "MMM d, yyyy")}
              </span>
            </div>
          </div>

          <p className="mt-3 text-center text-[11px] leading-relaxed text-muted-foreground">
            This is a private invite link and can only be used once.
          </p>

          {alreadyMember ? (
            <div className="mt-5 space-y-3">
              <div className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2.5 text-sm text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="size-4 shrink-0" />
                You&apos;re already a member of this workspace.
              </div>
              <Button asChild className="h-11 w-full gap-2 rounded-xl">
                <Link href={`/w/${invite.workspaceId}`}>
                  Open workspace
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
            </div>
          ) : emailMismatch ? (
            <div className="mt-5 rounded-xl border border-amber-500/25 bg-amber-500/10 p-4 text-sm leading-relaxed text-amber-800 dark:text-amber-200">
              This invitation is for <strong>{invite.email}</strong>. Sign in
              with that Keycloak account to join.
            </div>
          ) : user ? (
            <div className="mt-5 space-y-3">
              <JoinWorkspaceButton token={token} />
              <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
                Signed in as {user.email}. This invitation can only be used
                once.
              </p>
            </div>
          ) : (
            <div className="mt-5 space-y-3">
              <Button asChild size="lg" className="h-11 w-full gap-2 rounded-xl">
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
