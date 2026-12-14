import { getWorkspaceTelegramSettings } from "@/features/integrations/queries";
import { WorkspaceTelegramPanel } from "@/features/integrations/components/telegram-settings";
import {
  getTelegramBotUsername,
  telegramConfigured,
} from "@/lib/telegram";

export async function WorkspaceTelegramSection({
  workspaceId,
  userId,
  canManage,
}: {
  workspaceId: string;
  userId: string;
  canManage: boolean;
}) {
  const [data, botUsername] = await Promise.all([
    getWorkspaceTelegramSettings(workspaceId, userId),
    getTelegramBotUsername(),
  ]);

  return (
    <WorkspaceTelegramPanel
      workspaceId={workspaceId}
      canManage={canManage}
      telegramConfigured={telegramConfigured()}
      botUsername={botUsername}
      connections={data.connections}
      templates={data.templates}
      boards={data.boards}
      link={data.link}
    />
  );
}
