import { PageContainer } from "@/components/page-container";
import { PageHeader } from "@/components/page-header";
import {
  SettingsClient,
  type SettingsSection,
} from "@/features/settings/components/settings-client";
import { requireUser } from "@/lib/auth";
import { getNotificationPreferences } from "@/lib/notifications";
import { getUserWorkspaces } from "@/lib/queries";

const DESCRIPTIONS: Record<SettingsSection, string> = {
  profile: "Update how you appear to teammates, including your display name and photo.",
  appearance: "Choose how Orbitask looks and moves on this device.",
  notifications: "Choose in-app and email notification preferences.",
  workspaces: "Open workspace settings and manage team defaults.",
  shortcuts: "The keyboard shortcuts Orbitask actually implements.",
};

export async function SettingsView({ section }: { section: SettingsSection }) {
  const user = await requireUser();
  const [workspaces, notificationPreferences] = await Promise.all([
    getUserWorkspaces(user.id),
    getNotificationPreferences(user.id),
  ]);

  return (
    <PageContainer className="max-w-4xl">
      <PageHeader title="Settings" description={DESCRIPTIONS[section]} />
      <SettingsClient
        user={{
          id: user.id,
          name: user.name,
          email: user.email,
          image: user.image,
        }}
        workspaces={workspaces}
        notificationPreferences={notificationPreferences}
        section={section}
      />
    </PageContainer>
  );
}
