const RELOAD_STORAGE_KEY = "orbitask:chunk-reload-at";
const RELOAD_COOLDOWN_MS = 45_000;

const CHUNK_ERROR_PATTERNS = [
  /Failed to load chunk\b/i,
  /Loading chunk [\w-]+ failed/i,
  /Loading CSS chunk [\w-]+ failed/i,
  /error loading dynamically imported module/i,
  /Failed to fetch dynamically imported module/i,
  /Importing a module script failed/i,
];

function errorText(error: unknown): string {
  if (typeof error === "string") return error;
  if (!error || typeof error !== "object") return "";
  const record = error as {
    name?: unknown;
    message?: unknown;
    cause?: unknown;
  };
  const parts = [
    typeof record.name === "string" ? record.name : "",
    typeof record.message === "string" ? record.message : "",
    record.cause ? errorText(record.cause) : "",
  ];
  return parts.filter(Boolean).join(" ");
}

export function isChunkLoadError(error: unknown): boolean {
  const text = errorText(error);
  if (!text) return false;
  return CHUNK_ERROR_PATTERNS.some((pattern) => pattern.test(text));
}

/**
 * Reload once after a stale client chunk fails. The cooldown prevents a
 * reload loop if the chunk remains unavailable (for example while offline).
 */
export function tryReloadForChunkError(
  error: unknown,
  options: {
    storage?: Pick<Storage, "getItem" | "setItem"> | null;
    reload?: () => void;
    now?: () => number;
    cooldownMs?: number;
  } = {},
): boolean {
  if (!isChunkLoadError(error)) return false;

  const now = options.now ? options.now() : Date.now();
  const cooldownMs = options.cooldownMs ?? RELOAD_COOLDOWN_MS;
  let storage = options.storage;
  if (storage === undefined) {
    try {
      storage = typeof window !== "undefined" ? window.sessionStorage : null;
    } catch {
      storage = null;
    }
  }

  let lastReload = 0;
  try {
    lastReload = Number(storage?.getItem(RELOAD_STORAGE_KEY) ?? 0);
  } catch {
    lastReload = 0;
  }
  if (
    Number.isFinite(lastReload) &&
    lastReload > 0 &&
    now - lastReload < cooldownMs
  ) {
    return false;
  }

  try {
    storage?.setItem(RELOAD_STORAGE_KEY, String(now));
  } catch {
    // Session storage can be unavailable in hardened/private contexts.
  }

  const reload =
    options.reload ??
    (() => {
      if (typeof window !== "undefined") window.location.reload();
    });
  reload();
  return true;
}
