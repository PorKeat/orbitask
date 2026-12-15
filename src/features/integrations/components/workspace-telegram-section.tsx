import { getWorkspaceTelegramSettings } from "@/features/integrations/queries";
import { WorkspaceTelegramPanel } from "@/features/integrations/components/telegram-settings";
import { telegramConfigured } from "@/lib/telegram";

export async function WorkspaceTelegramSection({
  workspaceId,
  userId,
  canManage,
}: {
  workspaceId: string;
  userId: string;
  canManage: boolean;
}) {
  const data = await getWorkspaceTelegramSettings(workspaceId, userId);

  return (
    <WorkspaceTelegramPanel
      workspaceId={workspaceId}
      canManage={canManage}
      telegramConfigured={telegramConfigured()}
      connections={data.connections}
      boardConnections={data.boardConnections}
      boardRoutes={data.boardRoutes}
      templates={data.templates}
      boards={data.boards}
      link={data.link}
    />
  );
}
