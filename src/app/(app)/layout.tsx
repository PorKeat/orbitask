import { redirect } from "next/navigation";

import { AppShell } from "@/components/app-shell/app-shell";
import { getCurrentUser } from "@/lib/auth";
import { acceptPendingInvites } from "@/lib/pending-invites";
import {
  getMyWorkCount,
  getNotifications,
  getRecentBoards,
  getSidebarWorkspaces,
} from "@/lib/queries";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [invitesAccepted, initialLayoutData] = await Promise.all([
    acceptPendingInvites(user.id, user.email),
    Promise.all([
      getSidebarWorkspaces(user.id),
      getMyWorkCount(user.id),
      getRecentBoards(user.id, 3),
      getNotifications(user.id),
    ]),
  ]);
  let [workspaces, myWorkCount, recentBoards, notificationData] =
    initialLayoutData;
  // Accepting a pending invite is rare; only refetch the layout when the check
  // actually added a workspace.
  if (invitesAccepted > 0) {
    [workspaces, myWorkCount, recentBoards, notificationData] =
      await Promise.all([
        getSidebarWorkspaces(user.id),
        getMyWorkCount(user.id),
        getRecentBoards(user.id, 3),
        getNotifications(user.id),
      ]);
  }

  const notifications = notificationData.items.map((notification) => ({
    ...notification,
    readAt: notification.readAt?.toISOString() ?? null,
    createdAt: notification.createdAt.toISOString(),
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
      notificationUnreadCount={notificationData.unreadCount}
    >
      {children}
    </AppShell>
  );
}
