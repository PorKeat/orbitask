import Link from "next/link";
import { ArrowUpRight, ChevronRight, Settings } from "lucide-react";

import { PageContainer } from "@/components/page-container";
import { PageHeader } from "@/components/page-header";
import { Panel, PanelHeader } from "@/components/panel";
import { WorkspaceAvatar } from "@/components/user-avatar";
import { ProfileEditor } from "@/features/profile/components/profile-editor";
import { requireUser } from "@/lib/auth";
import { getMyWorkCount, getUserWorkspaces } from "@/lib/queries";
import { workspaceLogoUrl } from "@/lib/workspace-logo";

export default async function ProfilePage() {
  const user = await requireUser();
  const [workspaces, myWorkCount] = await Promise.all([
    getUserWorkspaces(user.id),
    getMyWorkCount(user.id),
  ]);

  return (
    <PageContainer className="max-w-5xl">
      <PageHeader
        title="Profile"
        description="Manage how you appear to teammates across Orbitask."
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Panel>
          <PanelHeader
            title="Your profile"
            description="Shown on boards, cards, comments, and mentions."
          />
          <div className="p-5">
            <ProfileEditor user={user} />
          </div>
        </Panel>

        <aside className="space-y-4">
          <Panel>
            <PanelHeader title="Overview" description="Your Orbitask activity" />
            <div className="grid grid-cols-2 gap-px bg-border">
              <Link
                href="/my-work"
                className="bg-card px-4 py-3.5 transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring focus-visible:outline-none"
              >
                <p className="text-[11px] font-medium text-muted-foreground">
                  Assigned cards
                </p>
                <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">
                  {myWorkCount}
                </p>
              </Link>
              <div className="bg-card px-4 py-3.5">
                <p className="text-[11px] font-medium text-muted-foreground">
                  Workspaces
                </p>
                <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">
                  {workspaces.length}
                </p>
              </div>
            </div>
          </Panel>

          <Panel>
            <PanelHeader
              title="Workspaces"
              action={
                <Link
                  href="/settings/workspaces"
                  className="flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  Manage
                  <ArrowUpRight className="size-3" />
                </Link>
              }
            />
            {workspaces.length === 0 ? (
              <p className="px-4 py-4 text-sm text-muted-foreground">
                No workspaces yet.
              </p>
            ) : (
              <div className="space-y-0.5 p-2">
                {workspaces.map((workspace) => (
                  <Link
                    key={workspace.id}
                    href={`/w/${workspace.id}`}
                    className="flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <WorkspaceAvatar
                      name={workspace.name}
                      color={workspace.color}
                      image={workspaceLogoUrl(workspace)}
                      className="size-8 rounded-lg text-[11px]"
                    />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">
                      {workspace.name}
                    </span>
                    <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
                  </Link>
                ))}
              </div>
            )}
          </Panel>

          <Panel>
            <PanelHeader title="Account" />
            <div className="p-2">
              <Link
                href="/settings"
                className="flex items-center gap-2 rounded-lg px-2 py-2 text-sm font-medium transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <Settings className="size-4 text-muted-foreground" />
                Settings
                <ChevronRight className="ml-auto size-3.5 text-muted-foreground" />
              </Link>
            </div>
          </Panel>
        </aside>
      </div>
    </PageContainer>
  );
}
