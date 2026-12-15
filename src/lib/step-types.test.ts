import { describe, expect, it } from "vitest";

import {
  BUILTIN_STEP_TYPES,
  compatibilityRoleForStepType,
  normalizeStepTypeBehaviors,
  resolveStepTypeDefinition,
  stepTypeDefaultLabel,
  stepTypeShowsCardBadge,
  toWorkflowStepType,
} from "@/lib/step-types";

describe("workflow step types", () => {
  it("defines the built-in presets with expected behaviors", () => {
    expect(BUILTIN_STEP_TYPES.map((type) => type.id)).toEqual([
      "standard",
      "done",
      "issue",
      "blocked",
      "error",
    ]);
    expect(
      resolveStepTypeDefinition({ stepTypeId: "done" }).behaviors,
    ).toMatchObject({ completesCard: true, showBadge: true });
    expect(
      resolveStepTypeDefinition({ stepTypeId: "blocked" }).behaviors,
    ).toMatchObject({ completesCard: false, showBadge: true });
    expect(stepTypeDefaultLabel(resolveStepTypeDefinition({ stepTypeId: "blocked" }))).toEqual(
      { name: "Blocked", color: "#F97316" },
    );
  });

  it("normalizes custom step types and falls back for invalid values", () => {
    const custom = toWorkflowStepType({
      id: "custom-shipped",
      name: "Shipped",
      description: "Ready to ship",
      icon: "rocket",
      color: "#A855F7",
      behaviors: { completesCard: true },
    });
    expect(custom).toMatchObject({
      id: "custom-shipped",
      builtIn: false,
      icon: "rocket",
      color: "#A855F7",
      behaviors: { completesCard: true, showBadge: true, lockCards: false },
    });
    expect(
      normalizeStepTypeBehaviors({ showBadge: false, lockCards: true }),
    ).toEqual({ completesCard: false, showBadge: false, lockCards: true });

    const resolved = resolveStepTypeDefinition(
      { role: "normal", stepTypeId: "custom-shipped" },
      [
        {
          id: "custom-shipped",
          name: "Shipped",
          description: "Ready to ship",
          icon: "rocket",
          color: "#A855F7",
          behaviors: { completesCard: true },
        },
      ],
    );
    expect(resolved.id).toBe("custom-shipped");
    expect(resolved.behaviors.completesCard).toBe(true);
    expect(compatibilityRoleForStepType(resolved)).toBe("done");

    const fallback = resolveStepTypeDefinition({
      role: "issue",
      stepTypeId: "missing-custom",
    });
    expect(fallback.id).toBe("issue");
  });

  it("controls card badges for list and custom status steps", () => {
    expect(
      stepTypeShowsCardBadge({ kind: "list", stepTypeId: "standard" }),
    ).toBe(false);
    expect(
      stepTypeShowsCardBadge({ kind: "status", stepTypeId: "standard" }),
    ).toBe(true);
    expect(
      stepTypeShowsCardBadge({ kind: "list", stepTypeId: "done" }),
    ).toBe(true);

    const custom = toWorkflowStepType({
      id: "custom-hidden",
      name: "Hidden",
      description: "",
      icon: "flag",
      color: "#3B82F6",
      behaviors: { showBadge: false },
    });
    expect(
      stepTypeShowsCardBadge({
        kind: "status",
        stepTypeId: custom.id,
        stepType: custom,
      }),
    ).toBe(false);
  });
});
