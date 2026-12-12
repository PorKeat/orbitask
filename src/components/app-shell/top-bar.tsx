"use client";

import { Menu } from "lucide-react";

import { GlobalSearch } from "@/components/app-shell/global-search";
import { ThemeToggle } from "@/components/app-shell/theme-toggle";
import { UserMenu } from "@/components/app-shell/user-menu";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import type { CurrentUser } from "@/lib/types";

export function TopBar({
  user,
  onOpenSidebar,
}: {
  user: CurrentUser;
  onOpenSidebar: () => void;
}) {
  return (
    <header className="relative z-40 flex h-14 shrink-0 items-center gap-3 border-b border-border/60 bg-background/40 px-3 backdrop-blur-2xl sm:px-4">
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
        <div className="hidden items-center sm:flex">
          <ThemeToggle />
        </div>
        <UserMenu user={user} />
      </div>
    </header>
  );
}
