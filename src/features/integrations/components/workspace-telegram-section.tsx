import { getWorkspaceTelegramSettings } from "@/features/integrations/queries";
import { WorkspaceTelegramPanel } from "@/features/integrations/components/telegram-settings";
import { telegramConfigured } from "@/lib/telegram";

export async function WorkspaceTelegramSection({
  workspaceId,
  canManage,
}: {
  workspaceId: string;
  canManage: boolean;
}) {
  const data = await getWorkspaceTelegramSettings(workspaceId);

  return (
    <WorkspaceTelegramPanel
      workspaceId={workspaceId}
      canManage={canManage}
      telegramConfigured={telegramConfigured()}
      connections={data.connections}
      boardConnections={data.boardConnections}
      boardRoutes={data.boardRoutes}
      boards={data.boards}
    />
  );
}
