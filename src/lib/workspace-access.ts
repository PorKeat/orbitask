import "server-only";

import { cache } from "react";
import type { Role } from "@prisma/client";

import { prisma } from "@/lib/db";

export const getMembership = cache(async (workspaceId: string, userId: string) => {
  return prisma.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId, userId } },
  });
});

export async function getMembershipRole(workspaceId: string, userId: string) {
  const membership = await getMembership(workspaceId, userId);
  return membership?.role ?? null;
}

export type { Role };
