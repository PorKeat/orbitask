import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil } from "lucide-react";

import { PageContainer } from "@/components/page-container";
import { WorkspaceAvatar } from "@/components/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { WorkspaceTabs } from "@/features/workspaces/components/workspace-tabs";
import { requireUser } from "@/lib/auth";
import { getWorkspaceDetail } from "@/lib/queries";
import { getMembership } from "@/lib/workspace-access";
import { workspaceLogoUrl } from "@/lib/workspace-logo";

export default async function WorkspaceLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ workspaceId: string }>;
}) {
  const { workspaceId } = await params;
  const user = await requireUser();
  const membership = await getMembership(workspaceId, user.id);
  if (!membership) notFound();

  const workspace = await getWorkspaceDetail(workspaceId, user.id);
  if (!workspace) notFound();

  return (
    <PageContainer>
      <header className="mb-5 flex flex-wrap items-center gap-3">
        <WorkspaceAvatar
          name={workspace.name}
          color={workspace.color}
          image={workspaceLogoUrl(workspace)}
          className="size-11 rounded-xl text-sm"
        />
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-1">
            <h1 className="truncate text-[28px] font-semibold tracking-tight sm:text-[30px]">
              {workspace.name}
            </h1>
            {membership.role !== "MEMBER" && (
              <Button
                asChild
                variant="ghost"
                size="icon-xs"
                className="shrink-0 text-muted-foreground"
              >
                <Link
                  href={`/w/${workspaceId}/settings`}
                  aria-label="Edit workspace"
                  title="Edit workspace"
                >
                  <Pencil className="size-3.5" />
                </Link>
              </Button>
            )}
          </div>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {workspace.members.length}{" "}
            {workspace.members.length === 1 ? "member" : "members"} ·{" "}
            {workspace.boards.length}{" "}
            {workspace.boards.length === 1 ? "board" : "boards"}
          </p>
        </div>
        <div className="ml-auto">
          <Badge
            variant="secondary"
            className="capitalize"
            title="Your role in this workspace"
          >
            {membership.role.toLowerCase()}
          </Badge>
        </div>
      </header>

      <WorkspaceTabs workspaceId={workspaceId} />
      <div className="pt-6">{children}</div>
    </PageContainer>
  );
}
