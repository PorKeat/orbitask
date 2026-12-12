import { redirect } from "next/navigation";

import { AppShell } from "@/components/app-shell/app-shell";
import { getCurrentUser } from "@/lib/auth";
import { acceptPendingInvites } from "@/lib/pending-invites";
import {
  getMyWorkCount,
  getRecentBoards,
  getRecentMentions,
  getSidebarWorkspaces,
} from "@/lib/queries";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  await acceptPendingInvites(user.id, user.email);

  const [workspaces, myWorkCount, recentBoards, mentions] = await Promise.all([
    getSidebarWorkspaces(user.id),
    getMyWorkCount(user.id),
    getRecentBoards(user.id),
    getRecentMentions(user.id),
  ]);

  const issuer = process.env.AUTH_KEYCLOAK_ISSUER;
  const accountUrl = issuer
    ? `${issuer.replace(/\/$/, "")}/account`
    : undefined;
  const notifications = mentions.map((mention) => ({
    id: mention.commentId,
    body: mention.comment.body,
    createdAt: mention.comment.createdAt.toISOString(),
    author: mention.comment.author,
    card: mention.comment.card,
  }));

  return (
    <AppShell
      user={{
        id: user.id,
        name: user.name,
        email: user.email,
        image: user.image,
      }}
      workspaces={workspaces}
      myWorkCount={myWorkCount}
      recentBoards={recentBoards.map((entry) => entry.board)}
      notifications={notifications}
      accountUrl={accountUrl}
    >
      {children}
    </AppShell>
  );
}
