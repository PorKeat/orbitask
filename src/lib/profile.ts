export const DISPLAY_NAME_MAX_LENGTH = 60;
export const PROFILE_PHOTO_MAX_BYTES = 15 * 1024 * 1024;

export function normalizeDisplayName(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

export function profileAvatarStorageKey(userId: string) {
  return `profiles/${userId}/avatar.webp`;
}

export function profileAvatarUrl(
  userId: string,
  version?: string | number | null,
) {
  const base = `/api/profile/avatar/${encodeURIComponent(userId)}`;
  return version
    ? `${base}?v=${encodeURIComponent(String(version))}`
    : base;
}

export function isManagedAvatarUrl(image: string | null | undefined) {
  return Boolean(image?.startsWith("/api/profile/avatar/"));
}
