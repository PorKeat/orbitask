import { describe, expect, it } from "vitest";

import {
  isChunkLoadError,
  tryReloadForChunkError,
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

  it("ignores ordinary errors", () => {
    let reloaded = false;
    expect(
      tryReloadForChunkError(new Error("Permission denied"), {
        storage: memoryStorage(),
        reload: () => {
          reloaded = true;
        },
      }),
    ).toBe(false);
    expect(reloaded).toBe(false);
  });
});
