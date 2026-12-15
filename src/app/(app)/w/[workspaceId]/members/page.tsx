import { notFound } from "next/navigation";
import { format } from "date-fns";
import { Crown, Link2, Mail, Shield, User } from "lucide-react";

import { SectionHeader } from "@/components/section-header";
import { UserAvatar } from "@/components/user-avatar";
import { Badge } from "@/components/ui/badge";
import { InviteButton, RevokeInviteButton } from "@/features/workspaces/components/invite-button";
import { MemberActions } from "@/features/workspaces/components/member-actions";
import { requireUser } from "@/lib/auth";
import { getWorkspaceDetail } from "@/lib/queries";
import { getMembership } from "@/lib/workspace-access";

const roleIcon = {
  OWNER: Crown,
  ADMIN: Shield,
  MEMBER: User,
} as const;

export default async function WorkspaceMembersPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const { workspaceId } = await params;
  const user = await requireUser();
  const membership = await getMembership(workspaceId, user.id);
  if (!membership) notFound();
  const workspace = await getWorkspaceDetail(workspaceId, user.id);
  if (!workspace) notFound();

  const canManage = membership.role !== "MEMBER";
  const canInvite = canManage || workspace.membersCanInvite;

  return (
    <div className="space-y-7">
      <SectionHeader
        title="Members"
        description={`${workspace.members.length} ${
          workspace.members.length === 1 ? "person" : "people"
        } can access boards in this workspace.`}
        actions={
          canInvite ? (
            <InviteButton
              workspaceId={workspace.id}
              workspaceName={workspace.name}
              canManage
              canInviteAdmins={canManage}
            />
          ) : undefined
        }
      />

      <div className="overflow-hidden rounded-xl border border-border/70 bg-card">
        <div className="border-b border-border/70 bg-muted/30 px-4 py-2.5 text-xs font-medium text-muted-foreground">
          People
        </div>
        <div className="divide-y divide-border/60">
          {workspace.members.map((member) => {
            const RoleIcon = roleIcon[member.role];
            return (
              <div
                key={member.id}
                className="flex items-center gap-3 px-4 py-3"
              >
                <UserAvatar
                  name={member.user.name}
                  image={member.user.image}
                  size="lg"
                />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate text-sm font-medium">
                    {member.user.name}
                    {member.user.id === user.id && (
                      <span className="text-[11px] font-normal text-muted-foreground">
                        (you)
                      </span>
                    )}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {member.user.email}
                  </p>
                </div>
                <Badge
                  variant="outline"
                  className="hidden gap-1 capitalize sm:inline-flex"
                >
                  <RoleIcon className="size-3" />
                  {member.role.toLowerCase()}
                </Badge>
                <MemberActions
                  workspaceId={workspace.id}
                  userId={member.user.id}
                  memberName={member.user.name}
                  targetRole={member.role}
                  currentRole={membership.role}
                  isSelf={member.user.id === user.id}
                />
              </div>
            );
          })}
        </div>
      </div>

      {canManage && (
        <section className="space-y-3">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold tracking-tight">
              <Mail className="size-4 text-muted-foreground" />
              Pending invites
            </h3>
            <p className="text-xs text-muted-foreground">
              Keycloak invites and one-time links expire after 7 days. You can
              revoke either at any time.
            </p>
          </div>

          {workspace.invites.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
              No pending invites. Add someone with “Invite people”.
            </div>
          ) : (
            <div className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border/70 bg-card">
              {workspace.invites.map((invite) => (
                <div
                  key={invite.id}
                  className="flex items-center gap-3 px-4 py-3"
                >
                  {invite.email ? (
                    <Mail className="size-4 shrink-0 text-muted-foreground" />
                  ) : (
                    <Link2 className="size-4 shrink-0 text-muted-foreground" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="flex min-w-0 items-center gap-1.5 text-sm">
                      <span className="truncate">
                        {invite.email
                          ? invite.inviteeName ?? invite.email
                          : "Open invite link"}
                      </span>
                      <Badge
                        variant="secondary"
                        className="shrink-0 capitalize"
                      >
                        {invite.role.toLowerCase()}
                      </Badge>
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {invite.email
                        ? `${invite.email} · Keycloak invite`
                        : "One-time link"}{" "}
                      · expires {format(invite.expiresAt, "MMM d, yyyy")}
                    </p>
                  </div>
                  <RevokeInviteButton inviteId={invite.id} />
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
