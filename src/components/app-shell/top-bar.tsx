"use client";

import { Menu } from "lucide-react";

import { CreateMenu } from "@/components/app-shell/create-menu";
import { GlobalSearch } from "@/components/app-shell/global-search";
import { ThemeToggle } from "@/components/app-shell/theme-toggle";
import { UserMenu } from "@/components/app-shell/user-menu";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import type {
  CurrentUser,
  SidebarWorkspace,
  WorkspaceOption,
} from "@/lib/types";

export function TopBar({
  user,
  workspaces,
  onOpenSidebar,
}: {
  user: CurrentUser;
  workspaces: SidebarWorkspace[];
  onOpenSidebar: () => void;
}) {
  const workspaceOptions: WorkspaceOption[] = workspaces.map((workspace) => ({
    id: workspace.id,
    name: workspace.name,
    color: workspace.color,
  }));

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
        <div className="hidden items-center sm:flex">
          <ThemeToggle />
        </div>
        <CreateMenu workspaces={workspaceOptions} />
        <UserMenu user={user} />
      </div>
    </header>
  );
}
