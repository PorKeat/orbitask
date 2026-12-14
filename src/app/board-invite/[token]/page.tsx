import type { Metadata } from "next";
import Link from "next/link";
import { format } from "date-fns";
import { ArrowRight, CalendarDays, ShieldCheck, XCircle } from "lucide-react";

import { AuthShell } from "@/components/auth-shell";
import { WorkspaceAvatar } from "@/components/user-avatar";
import { Button } from "@/components/ui/button";
import { AcceptBoardInviteButton } from "@/app/board-invite/[token]/accept-board-invite-button";
import { getBoardAccess, getCurrentUser } from "@/lib/auth";
import {
  boardRoleAccessLevel,
  boardRoleLabel,
  hasBoardAccess,
} from "@/lib/board-roles";
import { prisma } from "@/lib/db";
import { hashInviteToken, isInviteUsable } from "@/lib/invites";
import { inviteLogoDataUrl } from "@/lib/invite-logo";

type BoardInvitePageProps = {
  params: Promise<{ token: string }>;
};

async function loadBoardInvite(token: string) {
  const invite = await prisma.boardInvite.findUnique({
    where: { tokenHash: hashInviteToken(token) },
    include: {
      board: {
        select: {
          id: true,
          name: true,
          workspaceId: true,
          workspace: {
            select: { name: true, color: true, logoImagePath: true },
          },
        },
      },
      createdBy: { select: { name: true } },
    },
  });
  if (!invite || !isInviteUsable(invite)) return null;
  if (!invite.board) return null;
  return invite;
}

export async function generateMetadata({
  params,
}: BoardInvitePageProps): Promise<Metadata> {
  const { token } = await params;
  const invite = await loadBoardInvite(token);
  if (!invite) {
    return {
      title: "Board invite unavailable · Orbitask",
      robots: { index: false, follow: false },
    };
  }
  const title = `Join ${invite.board.name} on Orbitask`;
  return {
    title,
    description: `${invite.createdBy.name ?? "A teammate"} invited you to collaborate on ${invite.board.name} in ${invite.board.workspace.name}.`,
    robots: { index: false, follow: false },
  };
}

export default async function BoardInvitePage({
  params,
}: BoardInvitePageProps) {
  const { token } = await params;
  const invite = await loadBoardInvite(token);
  const user = await getCurrentUser();
  const access =
    invite && user
      ? await getBoardAccess(user.id, invite.board.id)
      : null;
  const logo = invite
    ? await inviteLogoDataUrl(invite.board.workspace.logoImagePath)
    : null;
  const inviteLevel = invite ? boardRoleAccessLevel(invite.role) : null;
  const hasEnoughAccess = Boolean(
    access && inviteLevel && hasBoardAccess(access.accessLevel, inviteLevel),
  );

  return (
    <AuthShell showIcon={false}>
      {!invite ? (
        <div className="text-center">
          <XCircle className="mx-auto size-8 text-rose-600 dark:text-rose-400" />
          <h1 className="mt-3 text-xl font-semibold tracking-tight">
            Board invite unavailable
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
            This link is invalid, has already been used, or has expired. Ask a
            workspace admin for a new board invite.
          </p>
          <Button asChild className="mt-6 w-full">
            <Link href="/login">Go to sign in</Link>
          </Button>
        </div>
      ) : (
        <div>
          <div className="-mx-6 -mt-6 mb-6 overflow-hidden border-b border-border/60 sm:-mx-8 sm:-mt-8">
            <div
              className="relative isolate overflow-hidden px-6 pb-6 pt-7 text-center sm:px-8 sm:pt-8"
              style={{
                background: `linear-gradient(180deg, ${invite.board.workspace.color}18 0%, transparent 100%)`,
              }}
            >
              <div
                aria-hidden
                className="pointer-events-none absolute -top-24 -right-20 size-64 rounded-full opacity-25 blur-3xl"
                style={{ backgroundColor: invite.board.workspace.color }}
              />
              <div className="flex flex-col items-center">
                <WorkspaceAvatar
                  name={invite.board.name}
                  color={invite.board.workspace.color}
                  image={logo}
                  className="h-20 w-20 rounded-3xl text-xl shadow-lg ring-1 ring-black/5"
                />
                <span className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-background/70 px-3 py-1 text-[11px] font-semibold text-muted-foreground backdrop-blur">
                  <ShieldCheck className="size-3.5 text-brand" />
                  {boardRoleLabel(invite.role)}
                </span>
                <p className="mt-3 text-[11px] font-medium text-muted-foreground">
                  You&apos;re invited to collaborate on
                </p>
                <h1 className="mt-1 text-[27px] leading-tight font-semibold tracking-tight">
                  {invite.board.name}
                </h1>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  {invite.board.workspace.name} · invited by{" "}
                  {invite.createdBy.name ?? "a workspace admin"}
                </p>
              </div>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-border/70 bg-background/55">
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="flex items-center gap-2.5 text-sm text-muted-foreground">
                <span className="grid size-7 place-items-center rounded-lg bg-muted/70">
                  <ShieldCheck className="size-3.5" />
                </span>
                Access
              </span>
              <span className="text-sm font-medium text-foreground">
                {boardRoleLabel(invite.role)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-border/60 px-4 py-3">
              <span className="flex items-center gap-2.5 text-sm text-muted-foreground">
                <span className="grid size-7 place-items-center rounded-lg bg-muted/70">
                  <CalendarDays className="size-3.5" />
                </span>
                Expires
              </span>
              <span className="text-sm font-medium text-foreground">
                {format(invite.expiresAt, "MMM d, yyyy")}
              </span>
            </div>
          </div>

          <p className="mt-3 text-center text-[11px] leading-relaxed text-muted-foreground">
            This board invite is separate from workspace membership.
          </p>

          {invite.email &&
          (!user?.email ||
            invite.email.toLowerCase() !== user.email.toLowerCase()) ? (
            <div className="mt-5 rounded-xl border border-amber-500/25 bg-amber-500/10 p-4 text-sm leading-relaxed text-amber-800 dark:text-amber-200">
              This invite is for <strong>{invite.email}</strong>. Sign in with
              that Keycloak account to join this board.
            </div>
          ) : hasEnoughAccess ? (
            <div className="mt-5 space-y-3">
              <p className="text-center text-sm text-muted-foreground">
                You already have access to this board.
              </p>
              <Button asChild className="h-11 w-full gap-2 rounded-xl">
                <Link href={`/b/${invite.board.id}`}>
                  Open board
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
            </div>
          ) : user ? (
            <div className="mt-5">
              <AcceptBoardInviteButton token={token} />
              <p className="mt-3 text-center text-[11px] leading-relaxed text-muted-foreground">
                Signed in as {user.email ?? "your Keycloak account"}. This link
                can only be used once.
              </p>
            </div>
          ) : (
            <div className="mt-5 space-y-3">
              <Button asChild size="lg" className="h-11 w-full gap-2 rounded-xl">
                <Link
                  href={`/login?next=${encodeURIComponent(`/board-invite/${token}`)}`}
                >
                  Sign in to join
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
              <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
                You will return to this board invite after signing in.
              </p>
            </div>
          )}
        </div>
      )}
    </AuthShell>
  );
}
