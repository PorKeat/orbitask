/**
 * Build the authenticated URL for a workspace's uploaded logo. The storage key
 * is included as a cache-busting version so a replaced logo appears at once.
 */
export function workspaceLogoUrl(workspace: {
  id: string;
  logoImagePath?: string | null;
}) {
  if (!workspace.logoImagePath) return null;
  return `/api/workspace-logo/${workspace.id}?v=${encodeURIComponent(
    workspace.logoImagePath,
  )}`;
}
