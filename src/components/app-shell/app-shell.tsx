"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { X } from "lucide-react";

import { SidebarContent } from "@/components/app-shell/app-sidebar";
import { useAppRealtime } from "@/features/realtime/use-app-realtime";
import { OfflineProvider } from "@/components/offline-provider";
import { TopBar } from "@/components/app-shell/top-bar";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { CurrentUser, SidebarWorkspace } from "@/lib/types";

export function AppShell({
  user,
  workspaces,
  myWorkCount = 0,
  recentBoards = [],
  notifications = [],
  notificationUnreadCount = 0,
  children,
}: {
  user: CurrentUser;
  workspaces: SidebarWorkspace[];
  myWorkCount?: number;
  recentBoards?: Array<{ id: string; name: string; workspace: { name: string } }>;
  notifications?: import("@/lib/types").AppNotification[];
  notificationUnreadCount?: number;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const isBoard = pathname.startsWith("/b/");
  const [mobileOpen, setMobileOpen] = useState(false);
  const boardId = pathname.match(/^\/b\/([^/]+)/)?.[1];
  const workspaceId = pathname.match(/^\/w\/([^/]+)/)?.[1];
  const activeWorkspaceId =
    workspaceId ??
    workspaces.find((workspace) =>
      workspace.boards.some((board) => board.id === boardId),
    )?.id;

  useAppRealtime({
    currentUserId: user.id,
    onEvent: () => router.refresh(),
  });

  return (
    <>
      <div className="relative flex h-dvh flex-col overflow-hidden bg-transparent">
        <div
          aria-hidden
          className="app-ambient pointer-events-none absolute inset-0 overflow-hidden"
        />
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-3 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:text-sm focus:ring-2 focus:ring-ring"
        >
          Skip to main content
        </a>
        <TopBar
          user={user}
          onOpenSidebar={() => setMobileOpen(true)}
          notifications={notifications}
          notificationUnreadCount={notificationUnreadCount}
          activeWorkspaceId={activeWorkspaceId}
          showMenuOnDesktop={isBoard}
        />

        <OfflineProvider userId={user.id} />

        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetContent
            side="left"
            className="w-[300px] gap-0 p-0 sm:max-w-[300px]"
            showCloseButton={false}
          >
            <SheetHeader className="flex h-14 flex-row items-center justify-between border-b border-sidebar-border px-4">
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              <SheetDescription className="sr-only">
                Workspaces and boards
              </SheetDescription>
              <Logo href="/" />
              <SheetClose asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Close navigation"
                >
                  <X className="size-4" />
                </Button>
              </SheetClose>
            </SheetHeader>
            <div className="min-h-0 flex-1">
              <SidebarContent
                workspaces={workspaces}
                myWorkCount={myWorkCount}
                recentBoards={recentBoards}
                onNavigate={() => setMobileOpen(false)}
              />
            </div>
          </SheetContent>
        </Sheet>

        <div className="relative z-10 flex min-h-0 flex-1">
          {!isBoard && (
            <aside className="hidden w-[240px] shrink-0 border-r border-sidebar-border/70 lg:block">
              <SidebarContent
                workspaces={workspaces}
                myWorkCount={myWorkCount}
                recentBoards={recentBoards}
              />
            </aside>
          )}
          <main
            id="main-content"
            className={
              isBoard
                ? "min-h-0 flex-1 overflow-hidden"
                : "min-h-0 flex-1 overflow-y-auto"
            }
          >
            {children}
          </main>
        </div>
      </div>
    </>
  );
}
