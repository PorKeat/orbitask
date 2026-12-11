import { notFound } from "next/navigation";
import { format } from "date-fns";
import { Crown, Link2, Shield, User } from "lucide-react";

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
  const workspace = await getWorkspaceDetail(workspaceId);
  if (!workspace) notFound();

  const canManage = membership.role !== "MEMBER";

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight">Members</h2>
          <p className="text-sm text-muted-foreground">
            {workspace.members.length}{" "}
            {workspace.members.length === 1 ? "person" : "people"} can access
            boards in this workspace.
          </p>
        </div>
        <InviteButton
          workspaceId={workspace.id}
          workspaceName={workspace.name}
          canManage={canManage}
        />
      </div>

      <div className="overflow-hidden rounded-lg border border-border/70 bg-card">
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
              <Link2 className="size-4 text-muted-foreground" />
              Active invite links
            </h3>
            <p className="text-xs text-muted-foreground">
              Single-use links that expire after 7 days. The raw link is only
              shown once when generated.
            </p>
          </div>

          {workspace.invites.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
              No active invite links. Create one with “Invite people”.
            </div>
          ) : (
            <div className="divide-y divide-border/60 overflow-hidden rounded-lg border border-border/70 bg-card">
              {workspace.invites.map((invite) => (
                <div
                  key={invite.id}
                  className="flex items-center gap-3 px-4 py-3"
                >
                  <Link2 className="size-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm">
                      Invite as{" "}
                      <span className="font-medium">
                        {invite.role.toLowerCase()}
                      </span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Created by {invite.createdBy.name ?? "a teammate"} · expires{" "}
                      {format(invite.expiresAt, "MMM d, yyyy")}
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
