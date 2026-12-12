"use client";

import { useEffect, useState } from "react";
import { Menu } from "lucide-react";

import { GlobalSearch } from "@/components/app-shell/global-search";
import { ThemeToggle } from "@/components/app-shell/theme-toggle";
import { UserMenu } from "@/components/app-shell/user-menu";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { CurrentUser } from "@/lib/types";
import { cn } from "@/lib/utils";

export function TopBar({
  user,
  onOpenSidebar,
  realtimeConnected,
}: {
  user: CurrentUser;
  onOpenSidebar: () => void;
  realtimeConnected: boolean;
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  return (
    <header className="z-40 flex h-14 shrink-0 items-center gap-3 border-b border-border bg-background px-3 sm:px-4">
      <Button
        variant="ghost"
        size="icon"
        className="lg:hidden"
        onClick={onOpenSidebar}
        aria-label="Open navigation"
      >
        <Menu className="size-5" />
      </Button>

      <Logo className="shrink-0" />

      <div className="mx-auto hidden w-full max-w-xl md:block">
        <GlobalSearch />
      </div>

      <div className="ml-auto flex items-center gap-1.5">
        <div className="md:hidden">
          <GlobalSearch compact />
        </div>
        {mounted && (
          <Tooltip>
            <TooltipTrigger asChild>
              <span
                className="hidden items-center gap-1.5 rounded-md px-1.5 py-1 text-[11px] font-medium text-muted-foreground sm:flex"
                aria-label={
                  realtimeConnected
                    ? "Realtime connected"
                    : "Realtime reconnecting"
                }
              >
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    realtimeConnected
                      ? "bg-emerald-500"
                      : "animate-pulse bg-amber-500",
                  )}
                />
                <span className="hidden lg:inline">
                  {realtimeConnected ? "Live" : "Reconnecting"}
                </span>
              </span>
            </TooltipTrigger>
            <TooltipContent>
              {realtimeConnected
                ? "Live updates are connected."
                : "Live updates are reconnecting. The app still works."}
            </TooltipContent>
          </Tooltip>
        )}
        <div className="hidden items-center sm:flex">
          <ThemeToggle />
        </div>
        <UserMenu user={user} />
      </div>
    </header>
  );
}
