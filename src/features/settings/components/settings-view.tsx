import { PageContainer } from "@/components/page-container";
import { PageHeader } from "@/components/page-header";
import {
  SettingsClient,
  type SettingsSection,
} from "@/features/settings/components/settings-client";
import { requireUser } from "@/lib/auth";
import { getUserWorkspaces } from "@/lib/queries";

const DESCRIPTIONS: Record<SettingsSection, string> = {
  profile: "Your identity in Orbitask, managed through Keycloak.",
  appearance: "Choose how Orbitask looks and moves on this device.",
  notifications: "Control in-app alerts and mention notifications.",
  workspaces: "Open workspace settings and manage team defaults.",
  shortcuts: "The keyboard shortcuts Orbitask actually implements.",
};

export async function SettingsView({ section }: { section: SettingsSection }) {
  const user = await requireUser();
  const workspaces = await getUserWorkspaces(user.id);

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
        section={section}
      />
    </PageContainer>
  );
}
