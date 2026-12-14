"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Check,
  ChevronRight,
  Keyboard,
  Monitor,
  Moon,
  Rows3,
  Rows4,
  Settings,
  Sun,
} from "lucide-react";

import { UserAvatar, WorkspaceAvatar } from "@/components/user-avatar";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useDensity } from "@/components/density-provider";
import { usePreferences } from "@/components/preferences-provider";
import { useTheme } from "@/components/theme-provider";
import { updateNotificationPreferences } from "@/features/notifications/actions";
import { setThemeWithTransition } from "@/lib/theme";
import type { NotificationPreferences } from "@/lib/notifications";
import type { CurrentUser } from "@/lib/types";
import { cn } from "@/lib/utils";
import { workspaceLogoUrl } from "@/lib/workspace-logo";

export type SettingsSection =
  | "profile"
  | "appearance"
  | "notifications"
  | "workspaces"
  | "shortcuts";

type ThemeValue = "light" | "dark" | "system";
type DensityValue = "comfortable" | "compact";

const THEMES: Array<{
  value: ThemeValue;
  label: string;
  icon: typeof Sun;
}> = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border/70 bg-card p-5">
      <h2 className="text-sm font-semibold tracking-tight">{title}</h2>
      {description && (
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          {description}
        </p>
      )}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function SwitchRow({
  label,
  description,
  checked,
  onCheckedChange,
  disabled = false,
}: {
  label: string;
  description: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-lg border border-border/60 px-3 py-3">
      <div className="min-w-0">
        <p className="text-sm font-medium">{label}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
          {description}
        </p>
      </div>
      <Switch
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        aria-label={label}
      />
    </div>
  );
}

export function SettingsClient({
  user,
  workspaces,
  notificationPreferences,
  section,
}: {
  user: CurrentUser;
  workspaces: Array<{
    id: string;
    name: string;
    color: string;
    logoImagePath: string | null;
  }>;
  notificationPreferences: NotificationPreferences;
  section: SettingsSection;
}) {
  const { theme, setTheme } = useTheme();
  const { density, setDensity } = useDensity();
  const {
    reduceMotion,
    setReduceMotion,
    sidebarCollapsedDefault,
    setSidebarCollapsedDefault,
  } = usePreferences();
  const [notificationState, setNotificationState] = useState(
    notificationPreferences,
  );
  const [notificationPending, startNotificationTransition] = useTransition();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  function saveNotificationPreference(
    key: keyof NotificationPreferences,
    value: boolean,
  ) {
    const previous = notificationState;
    const next = { ...previous, [key]: value };
    setNotificationState(next);
    startNotificationTransition(async () => {
      const result = await updateNotificationPreferences(next);
      if (!result.ok) {
        toast.error(result.error);
        setNotificationState(previous);
      }
    });
  }

  const activeTheme = (mounted ? theme : "system") as ThemeValue;
  const activeDensity = (mounted ? density : "comfortable") as DensityValue;

  return (
    <div className="space-y-6">
      {section === "appearance" && (
      <Section
        title="Appearance"
        description="Choose how Orbitask looks and moves on this device."
      >
        <div className="space-y-5">
          <div>
            <p className="text-xs font-medium text-muted-foreground">Theme</p>
            <div
              role="group"
              aria-label="Theme"
              className="mt-2 flex flex-wrap gap-2"
            >
              {THEMES.map((option) => {
                const Icon = option.icon;
                const selected = activeTheme === option.value;
                return (
                  <Button
                    key={option.value}
                    type="button"
                    variant={selected ? "secondary" : "outline"}
                    className={cn(
                      "h-10 min-w-24 justify-start gap-2 rounded-lg px-3 text-xs",
                      selected && "ring-1 ring-border",
                    )}
                    aria-pressed={selected}
                    onClick={() => {
                      if (option.value === "system") {
                        setTheme("system");
                      } else {
                        setThemeWithTransition(setTheme, option.value);
                      }
                    }}
                  >
                    <Icon className="size-3.5 text-muted-foreground" />
                    {option.label}
                    {selected && (
                      <Check className="ml-auto size-3.5 text-brand" />
                    )}
                  </Button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-muted-foreground">Density</p>
            <div
              role="group"
              aria-label="Density"
              className="mt-2 flex flex-wrap gap-2"
            >
              {(
                [
                  {
                    value: "comfortable",
                    label: "Comfortable",
                    icon: Rows3,
                  },
                  { value: "compact", label: "Compact", icon: Rows4 },
                ] as const
              ).map((option) => {
                const Icon = option.icon;
                const selected = activeDensity === option.value;
                return (
                  <Button
                    key={option.value}
                    type="button"
                    variant={selected ? "secondary" : "outline"}
                    className={cn(
                      "h-10 min-w-28 justify-start gap-2 rounded-lg px-3 text-xs",
                      selected && "ring-1 ring-border",
                    )}
                    aria-pressed={selected}
                    onClick={() => setDensity(option.value)}
                  >
                    <Icon className="size-3.5 text-muted-foreground" />
                    {option.label}
                    {selected && (
                      <Check className="ml-auto size-3.5 text-brand" />
                    )}
                  </Button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <SwitchRow
              label="Reduce motion"
              description="Disable ambient, sidebar, and card animations."
              checked={reduceMotion}
              onCheckedChange={setReduceMotion}
            />
            <SwitchRow
              label="Sidebar collapsed by default"
              description="Start with workspace boards collapsed in the sidebar."
              checked={sidebarCollapsedDefault}
              onCheckedChange={setSidebarCollapsedDefault}
            />
          </div>
        </div>
      </Section>
      )}

      {section === "notifications" && (
      <Section
        title="Notifications"
        description="Choose which in-app and email alerts you receive. Email uses the address from your Keycloak account."
      >
        <div className="space-y-2">
          <SwitchRow
            label="In-app notifications"
            description="Show alerts in the notification bell."
            checked={notificationState.inApp}
            disabled={notificationPending}
            onCheckedChange={(value) =>
              saveNotificationPreference("inApp", value)
            }
          />
          <SwitchRow
            label="Email notifications"
            description={
              user.email
                ? `Send alerts to ${user.email}.`
                : "Add an email address in Keycloak to receive email alerts."
            }
            checked={notificationState.email}
            disabled={notificationPending || !user.email}
            onCheckedChange={(value) =>
              saveNotificationPreference("email", value)
            }
          />
        </div>

        <div className="mt-4 border-t border-border/60 pt-4">
          <p className="text-xs font-medium text-muted-foreground">
            Notify me about
          </p>
          <div className="mt-2 space-y-2">
            <SwitchRow
              label="Mentions"
              description="When a teammate @mentions you in a comment."
              checked={notificationState.mentions}
              disabled={notificationPending}
              onCheckedChange={(value) =>
                saveNotificationPreference("mentions", value)
              }
            />
            <SwitchRow
              label="Assignments"
              description="When a teammate assigns you to a card."
              checked={notificationState.assignments}
              disabled={notificationPending}
              onCheckedChange={(value) =>
                saveNotificationPreference("assignments", value)
              }
            />
            <SwitchRow
              label="Watched-card comments"
              description="When someone comments on a card you watch."
              checked={notificationState.comments}
              disabled={notificationPending}
              onCheckedChange={(value) =>
                saveNotificationPreference("comments", value)
              }
            />
          </div>
        </div>
      </Section>
      )}

      {section === "profile" && (
      <Section
        title="Profile"
        description="Your identity comes from Keycloak and is shown across your workspaces."
      >
        <div className="flex items-center gap-3">
          <UserAvatar name={user.name} image={user.image} size="lg" />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">
              {user.name ?? "Your account"}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {user.email ?? "No email"}
            </p>
          </div>
        </div>
      </Section>
      )}

      {section === "workspaces" && (
      <Section
        title="Workspaces"
        description="Open workspace settings to manage members, permissions, and defaults."
      >
        {workspaces.length === 0 ? (
          <p className="text-sm text-muted-foreground">No workspaces yet.</p>
        ) : (
          <div className="space-y-1">
            {workspaces.map((workspace) => (
              <Link
                key={workspace.id}
                href={`/w/${workspace.id}/settings`}
                className="flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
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
                <Settings className="size-4 shrink-0 text-muted-foreground" />
                <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
              </Link>
            ))}
          </div>
        )}
      </Section>
      )}

      {section === "shortcuts" && (
      <Section
        title="Shortcuts"
        description="The shortcuts Orbitask actually implements."
      >
        <ul className="space-y-2">
          {[
            { keys: ["⌘", "K"], label: "Search boards, cards, comments, and files" },
            { keys: ["?"], label: "Open Help & shortcuts" },
            { keys: ["Esc"], label: "Close a dialog, menu, or card" },
          ].map((shortcut) => (
            <li
              key={shortcut.label}
              className="flex items-center justify-between gap-3 text-sm"
            >
              <span className="text-muted-foreground">{shortcut.label}</span>
              <span className="flex shrink-0 items-center gap-1">
                {shortcut.keys.map((key) => (
                  <kbd
                    key={key}
                    className="rounded border border-border/70 bg-muted/40 px-1.5 py-0.5 font-sans text-[10px] font-medium text-muted-foreground"
                  >
                    {key}
                  </kbd>
                ))}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
          <Keyboard className="size-3.5" />
          Press <kbd className="rounded border px-1">?</kbd> anywhere to reopen
          help.
        </p>
      </Section>
      )}

    </div>
  );
}
