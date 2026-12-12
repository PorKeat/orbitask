"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

export function WorkspaceTabs({ workspaceId }: { workspaceId: string }) {
  const pathname = usePathname();
  const tabs = [
    { label: "Boards", href: `/w/${workspaceId}` },
    { label: "Members", href: `/w/${workspaceId}/members` },
    { label: "Activity", href: `/w/${workspaceId}/activity` },
    { label: "Settings", href: `/w/${workspaceId}/settings` },
  ];

  return (
    <nav className="flex items-center gap-1 border-b border-border/70">
      {tabs.map((tab) => {
        const active =
          tab.href === `/w/${workspaceId}`
            ? pathname === tab.href
            : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={cn(
              "relative px-3 py-2.5 text-sm font-medium transition-colors",
              active
                ? "text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {tab.label}
            {active && (
              <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-brand" />
            )}
          </Link>
        );
      })}
    </nav>
  );
}
