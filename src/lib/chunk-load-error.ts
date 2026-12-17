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

const SERVER_ACTION_MISMATCH_PATTERNS = [
  /Failed to find Server Action\b/i,
  /Server Action ".*" was not found on the server/i,
  /failed-to-find-server-action/i,
  /UnrecognizedActionError/,
];

const ORIGIN_UNAVAILABLE_PATTERNS = [
  /An unexpected response was received from the server/i,
  /Failed to fetch RSC payload/i,
  /Failed to load resource: the server responded with a status of (?:502|503)/i,
];

type ReloadOptions = {
  storage?: Pick<Storage, "getItem" | "setItem"> | null;
  reload?: () => void;
  now?: () => number;
  cooldownMs?: number;
};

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

export function isServerActionMismatchError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const record = error as { name?: unknown };
  if (record.name === "UnrecognizedActionError") return true;
  const text = errorText(error);
  if (!text) return false;
  return SERVER_ACTION_MISMATCH_PATTERNS.some((pattern) => pattern.test(text));
}

export function isStaleBuildError(error: unknown): boolean {
  return isChunkLoadError(error) || isServerActionMismatchError(error);
}

export function isOriginUnavailableError(error: unknown): boolean {
  const text = errorText(error);
  if (!text) return false;
  return ORIGIN_UNAVAILABLE_PATTERNS.some((pattern) => pattern.test(text));
}

/**
 * Reload once after a stale client chunk or Server Action fails. The cooldown
 * prevents a reload loop if the failure persists (for example while offline).
 */
function reloadOnce(options: ReloadOptions): boolean {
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

export function tryReloadForChunkError(
  error: unknown,
  options: ReloadOptions = {},
): boolean {
  if (!isChunkLoadError(error)) return false;
  return reloadOnce(options);
}

/**
 * Recover from deployment skew after a redeploy. Old tabs keep old chunk
 * hashes and Server Action IDs; one reload fetches the current deployment.
 */
export function tryReloadForStaleBuild(
  error: unknown,
  options: ReloadOptions = {},
): boolean {
  if (!isStaleBuildError(error)) return false;
  return reloadOnce(options);
}

export function tryReloadForNewDeployment(
  options: ReloadOptions = {},
): boolean {
  return reloadOnce(options);
}

/**
 * Recover from a brief origin outage (for example a 502/503 from the proxy or
 * a truncated RSC response) with the same one-reload cooldown as version skew.
 * Skip the reload when the browser knows it is offline so offline work is not
 * interrupted.
 */
export function tryReloadForRecoverableError(
  error: unknown,
  options: ReloadOptions = {},
): boolean {
  if (isStaleBuildError(error)) {
    return reloadOnce(options);
  }
  if (!isOriginUnavailableError(error)) return false;
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return false;
  }
  return reloadOnce(options);
}
