import { notFound } from "next/navigation";

import { SettingsView } from "@/features/settings/components/settings-view";
import type { SettingsSection } from "@/features/settings/components/settings-client";

const SECTIONS: SettingsSection[] = [
  "profile",
  "appearance",
  "notifications",
  "workspaces",
  "shortcuts",
];

export default async function SettingsSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  if (!SECTIONS.includes(section as SettingsSection)) notFound();
  return <SettingsView section={section as SettingsSection} />;
}
