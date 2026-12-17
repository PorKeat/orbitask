import { describe, expect, it, vi } from "vitest";

import {
  isChunkLoadError,
  isOriginUnavailableError,
  isServerActionMismatchError,
  isStaleBuildError,
  tryReloadForChunkError,
  tryReloadForNewDeployment,
  tryReloadForRecoverableError,
  tryReloadForStaleBuild,
} from "@/lib/chunk-load-error";

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem(key: string) {
      return values.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      values.set(key, value);
    },
  };
}

describe("chunk load error recovery", () => {
  it("recognizes stale Next.js chunk failures", () => {
    expect(
      isChunkLoadError(
        new Error(
          "Failed to load chunk /_next/static/chunks/lj00ad5zeiwlv.js from module 28866",
        ),
      ),
    ).toBe(true);
    expect(
      isChunkLoadError(
        Object.assign(new Error("Loading chunk 42 failed."), {
          name: "ChunkLoadError",
        }),
      ),
    ).toBe(true);
    expect(
      isChunkLoadError(new Error("Failed to fetch dynamically imported module")),
    ).toBe(true);
    expect(isChunkLoadError(new Error("Board not found."))).toBe(false);
  });

  it("recognizes Server Action version skew errors", () => {
    expect(
      isServerActionMismatchError(
        new Error(
          'Server Action "abc123" was not found on the server. \nRead more: https://nextjs.org/docs/messages/failed-to-find-server-action',
        ),
      ),
    ).toBe(true);
    expect(
      isServerActionMismatchError(
        new Error(
          'Failed to find Server Action "abc123". This request might be from an older or newer deployment.',
        ),
      ),
    ).toBe(true);
    expect(
      isServerActionMismatchError(
        Object.assign(new Error("Action failed"), {
          name: "UnrecognizedActionError",
        }),
      ),
    ).toBe(true);
    expect(isServerActionMismatchError(new Error("Permission denied"))).toBe(
      false,
    );
    expect(isStaleBuildError(new Error("Board not found."))).toBe(false);
  });

  it("reloads once and respects the cooldown", () => {
    const storage = memoryStorage();
    let reloads = 0;
    const reload = () => {
      reloads += 1;
    };
    const error = new Error(
      "Failed to load chunk /_next/static/chunks/old.js from module 1",
    );

    expect(
      tryReloadForChunkError(error, {
        storage,
        reload,
        now: () => 1_000,
        cooldownMs: 45_000,
      }),
    ).toBe(true);
    expect(reloads).toBe(1);

    expect(
      tryReloadForChunkError(error, {
        storage,
        reload,
        now: () => 20_000,
        cooldownMs: 45_000,
      }),
    ).toBe(false);
    expect(reloads).toBe(1);

    expect(
      tryReloadForChunkError(error, {
        storage,
        reload,
        now: () => 50_000,
        cooldownMs: 45_000,
      }),
    ).toBe(true);
    expect(reloads).toBe(2);
  });

  it("recognizes transient origin outages", () => {
    expect(
      isOriginUnavailableError(
        new Error("An unexpected response was received from the server."),
      ),
    ).toBe(true);
    expect(
      isOriginUnavailableError(
        new Error(
          "Failed to load resource: the server responded with a status of 503 (Service Unavailable)",
        ),
      ),
    ).toBe(true);
    expect(
      isOriginUnavailableError(new Error("Failed to fetch RSC payload")),
    ).toBe(true);
    expect(isOriginUnavailableError(new Error("Permission denied"))).toBe(
      false,
    );
  });

  it("reloads once for origin outages unless the browser is offline", () => {
    const storage = memoryStorage();
    let reloads = 0;
    const reload = () => {
      reloads += 1;
    };
    const outage = new Error(
      "An unexpected response was received from the server.",
    );

    vi.stubGlobal("navigator", { onLine: false });
    expect(
      tryReloadForRecoverableError(outage, {
        storage,
        reload,
        now: () => 1_000,
        cooldownMs: 45_000,
      }),
    ).toBe(false);
    expect(reloads).toBe(0);

    vi.stubGlobal("navigator", { onLine: true });
    expect(
      tryReloadForRecoverableError(outage, {
        storage,
        reload,
        now: () => 1_000,
        cooldownMs: 45_000,
      }),
    ).toBe(true);
    expect(reloads).toBe(1);
    expect(
      tryReloadForRecoverableError(outage, {
        storage,
        reload,
        now: () => 10_000,
        cooldownMs: 45_000,
      }),
    ).toBe(false);
    expect(reloads).toBe(1);
    vi.unstubAllGlobals();
  });

  it("reloads once for Server Action mismatches and deployment changes", () => {
    const storage = memoryStorage();
    let reloads = 0;
    const reload = () => {
      reloads += 1;
    };
    const mismatch = new Error(
      'Server Action "old" was not found on the server.',
    );

    expect(
      tryReloadForStaleBuild(mismatch, {
        storage,
        reload,
        now: () => 1_000,
        cooldownMs: 45_000,
      }),
    ).toBe(true);
    expect(reloads).toBe(1);

    expect(
      tryReloadForStaleBuild(mismatch, {
        storage,
        reload,
        now: () => 10_000,
        cooldownMs: 45_000,
      }),
    ).toBe(false);
    expect(reloads).toBe(1);

    expect(
      tryReloadForNewDeployment({
        storage,
        reload,
        now: () => 60_000,
        cooldownMs: 45_000,
      }),
    ).toBe(true);
    expect(reloads).toBe(2);

    expect(
      tryReloadForStaleBuild(new Error("Permission denied"), {
        storage,
        reload,
        now: () => 120_000,
        cooldownMs: 45_000,
      }),
    ).toBe(false);
    expect(reloads).toBe(2);
  });
});
