import Link from "next/link";
import { notFound } from "next/navigation";
import { formatDistanceToNow } from "date-fns";

import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { UserAvatar } from "@/components/user-avatar";
import { requireUser } from "@/lib/auth";
import { getWorkspaceAuditEvents, getWorkspaceDetail } from "@/lib/queries";
import { getMembership } from "@/lib/workspace-access";

const ACTION_LABELS: Record<string, string> = {
  "workspace.updated": "Workspace",
  "board.created": "Board",
  "board.updated": "Board",
  "board.archived": "Board",
  "board.restored": "Board",
  "board.exported": "Board",
  "board.workflow_updated": "Board",
  "board.step_type_created": "Board",
  "board.step_type_updated": "Board",
  "board.step_type_deleted": "Board",
  "card.created": "Card",
  "card.updated": "Card",
  "card.moved": "Card",
  "card.assigned": "Card",
  "card.unassigned": "Card",
  "card.workflow_transition": "Card",
  "card.completed": "Card",
  "card.reopened": "Card",
  "card.archived": "Card",
  "card.restored": "Card",
  "card.deleted": "Card",
  "comment.created": "Comment",
  "comment.deleted": "Comment",
  "invite.created": "Invite",
  "invite.revoked": "Invite",
  "member.joined": "Member",
  "member.removed": "Member",
  "member.role_changed": "Member",
  "member.ownership_transferred": "Member",
};

export default async function WorkspaceActivityPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const { workspaceId } = await params;
  const user = await requireUser();
  const membership = await getMembership(workspaceId, user.id);
  if (!membership) notFound();

  const [workspace, events] = await Promise.all([
    getWorkspaceDetail(workspaceId, user.id),
    getWorkspaceAuditEvents(workspaceId, user.id),
  ]);
  if (!workspace) notFound();

  return (
    <div className="space-y-5">
      <PageHeader
        title="Activity"
        description="A workspace-wide audit trail of changes made by your team."
      />

      {events.length === 0 ? (
        <EmptyState
          title="No activity yet"
          description="Board, card, member, and comment changes will appear here."
        />
      ) : (
        <ol className="overflow-hidden rounded-xl border border-border/70 bg-card">
          {events.map((event) => (
            <li
              key={event.id}
              className="flex items-start gap-3 border-b border-border/60 px-4 py-3 last:border-b-0"
            >
              <UserAvatar
                name={event.actor?.name ?? "System"}
                image={event.actor?.image ?? null}
                className="mt-0.5 size-7 shrink-0 rounded-full text-[10px]"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm">
                  <span className="font-medium">
                    {event.actor?.name ?? "System"}
                  </span>{" "}
                  <span className="text-muted-foreground">{event.summary}</span>
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
                  <span className="rounded border border-border/70 px-1.5 py-0.5">
                    {ACTION_LABELS[event.action] ?? "Change"}
                  </span>
                  {event.board && (
                    <Link
                      href={`/b/${event.board.id}`}
                      className="hover:text-foreground hover:underline"
                    >
                      {event.board.name}
                    </Link>
                  )}
                  <span>·</span>
                  <span>
                    {formatDistanceToNow(new Date(event.createdAt), {
                      addSuffix: true,
                    })}
                  </span>
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
