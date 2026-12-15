"use client";

import { useEffect, useState } from "react";
import { HelpCircle, Menu } from "lucide-react";

import { GlobalSearch } from "@/components/app-shell/global-search";
import { HelpDialog } from "@/components/app-shell/help-dialog";
import { NotificationBell } from "@/components/app-shell/notification-bell";
import { UserMenu } from "@/components/app-shell/user-menu";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { CurrentUser, AppNotification } from "@/lib/types";

export function TopBar({
  user,
  onOpenSidebar,
  notifications = [],
  notificationUnreadCount = 0,
  activeWorkspaceId,
  showMenuOnDesktop = false,
}: {
  user: CurrentUser;
  onOpenSidebar: () => void;
  notifications?: AppNotification[];
  notificationUnreadCount?: number;
  activeWorkspaceId?: string;
  showMenuOnDesktop?: boolean;
}) {
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "?" || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (
        target?.closest("input, textarea, select, [contenteditable=true]")
      ) {
        return;
      }
      event.preventDefault();
      setHelpOpen(true);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <>
      <header className="liquid-chrome relative z-40 flex h-14 shrink-0 items-center gap-3 border-b px-3 sm:px-4">
        <Button
          variant="ghost"
          size="icon"
          className={showMenuOnDesktop ? "inline-flex" : "lg:hidden"}
          onClick={onOpenSidebar}
          aria-label="Open navigation"
        >
          <Menu className="size-5" />
        </Button>

        <Logo className="shrink-0" />

        <div className="mx-auto hidden w-full max-w-xl md:block">
          <GlobalSearch />
        </div>

        <div className="ml-auto flex items-center gap-1">
          <div className="md:hidden">
            <GlobalSearch compact />
          </div>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="text-muted-foreground hover:bg-muted hover:text-foreground"
                onClick={() => setHelpOpen(true)}
                aria-label="Help and shortcuts"
              >
                <HelpCircle className="size-4.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Help and shortcuts · ?</TooltipContent>
          </Tooltip>
          <NotificationBell
            notifications={notifications}
            unreadCount={notificationUnreadCount}
          />
          <UserMenu
            user={user}
            activeWorkspaceId={activeWorkspaceId}
            onOpenHelp={() => setHelpOpen(true)}
          />
        </div>
      </header>
      {helpOpen && <HelpDialog open onOpenChange={setHelpOpen} />}
    </>
  );
}
