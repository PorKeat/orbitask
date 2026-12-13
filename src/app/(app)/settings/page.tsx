import { PageContainer } from "@/components/page-container";
import { PageHeader } from "@/components/page-header";
import { SettingsClient } from "@/features/settings/components/settings-client";
import { requireUser } from "@/lib/auth";
import { getUserWorkspaces } from "@/lib/queries";

export default async function SettingsPage() {
  const user = await requireUser();
  const workspaces = await getUserWorkspaces(user.id);

  return (
    <PageContainer className="max-w-4xl">
      <PageHeader
        title="Settings"
        description="Control your appearance, notifications, and workspace defaults."
      />
      <SettingsClient
        user={{
          id: user.id,
          name: user.name,
          email: user.email,
          image: user.image,
        }}
        workspaces={workspaces}
      />
    </PageContainer>
  );
}
