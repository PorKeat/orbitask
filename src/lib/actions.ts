import "server-only";

import { ZodError } from "zod";

import type { ActionResult } from "@/lib/action-state";

export async function safeAction<T>(
  run: () => Promise<T>,
): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await run() };
  } catch (error) {
    if (error instanceof ZodError) {
      return {
        ok: false,
        error: error.issues[0]?.message ?? "Please check the values and try again.",
      };
    }
    if (error instanceof Error && error.message) {
      return { ok: false, error: error.message };
    }
    console.error(error);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}
