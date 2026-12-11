import { format, isThisYear, isToday, isTomorrow } from "date-fns";

const AVATAR_GRADIENTS = [
  "from-amber-400 to-orange-600",
  "from-sky-400 to-blue-600",
  "from-emerald-400 to-teal-600",
  "from-violet-400 to-purple-600",
  "from-rose-400 to-pink-600",
  "from-cyan-400 to-sky-600",
];

export function initials(name?: string | null) {
  const parts = (name ?? "?").trim().split(/\s+/).filter(Boolean);
  const value = `${parts[0]?.[0] ?? ""}${parts[1]?.[0] ?? ""}`.toUpperCase();
  return value || "?";
}

export function avatarGradient(seed: string) {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = seed.charCodeAt(index) + ((hash << 5) - hash);
  }
  return AVATAR_GRADIENTS[Math.abs(hash) % AVATAR_GRADIENTS.length];
}

export function formatDueDate(value: Date | string) {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "No date";
  if (isToday(date)) return "Today";
  if (isTomorrow(date)) return "Tomorrow";
  return isThisYear(date) ? format(date, "MMM d") : format(date, "MMM d, yyyy");
}

export function isOverdue(value: Date | string) {
  const date = typeof value === "string" ? new Date(value) : value;
  return date.getTime() < Date.now();
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatMemberCount(count: number) {
  return `${count} ${count === 1 ? "member" : "members"}`;
}
