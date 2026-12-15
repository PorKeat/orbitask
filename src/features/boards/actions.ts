"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import type { Prisma } from "@prisma/client";
import { generateKeyBetween } from "fractional-indexing";
import { z } from "zod";

import { safeAction } from "@/lib/actions";
import { recordAudit } from "@/lib/audit";
import type { ActionResult } from "@/lib/action-state";
import { requireBoardAccess, requireWorkspaceAccess } from "@/lib/auth";
import { isCoverPreset } from "@/lib/covers";
import { prisma } from "@/lib/db";
import { getKeycloakUser, searchKeycloakUsers } from "@/lib/keycloak-admin";
import { methodologyProfile } from "@/lib/methodology";
import { recordBoardView } from "@/lib/queries";
import { notifyBoard, notifyWorkspace } from "@/lib/realtime";
import { deleteObject, deletePrefix } from "@/lib/storage";
import {
  importTrelloImages,
  type TrelloAttachmentPlanItem,
} from "@/lib/trello-attachments";
import {
  TRELLO_IMPORT_LIMITS,
  trelloDoneListId,
  trelloListRole,
  type TrelloImportCard,
  type TrelloImportLabel,
  type TrelloImportList,
} from "@/lib/trello-import";
import type { WorkspaceMemberOption } from "@/lib/types";
import {
  defaultWorkflow,
  normalizeWorkflow,
  serializeWorkflowForStorage,
  syncWorkflowLabelLinks,
  type BoardWorkflow,
} from "@/lib/workflow";
import {
  ensureDefaultLabelsForBoard,
  ensureWorkflowRoleLabels,
} from "@/lib/workflow-labels";

const boardName = z
  .string()
  .trim()
  .min(1, "Board name is required")
  .max(80, "Board name is too long");

const methodologySchema = z.enum([
  "KANBAN",
  "SCRUM",
  "SCRUMBAN",
  "AGILE",
  "WATERFALL",
  "HYBRID",
]);

const visibilitySchema = z.enum(["PRIVATE", "WORKSPACE", "PUBLIC"]);
const boardViewSchema = z.enum([
  "board",
  "backlog",
  "table",
  "calendar",
  "timeline",
  "dashboard",
  "map",
]);

const createBoardSchema = z.object({
  workspaceId: z.string().min(1),
  name: boardName,
  coverPreset: z.string().optional(),
  methodology: methodologySchema.optional(),
  visibility: visibilitySchema.optional(),
});

const updateBoardSchema = z.object({
  boardId: z.string().min(1),
  name: boardName.optional(),
  coverPreset: z.string().optional(),
  methodology: methodologySchema.optional(),
  visibility: visibilitySchema.optional(),
  defaultView: boardViewSchema.nullable().optional(),
  showCompletedByDefault: z.boolean().optional(),
  useCoverBackground: z.boolean().optional(),
  definitionOfDone: z.string().max(10_000).nullable().optional(),
});

const workflowNodeSchema = z.object({
  id: z.string().trim().min(1).max(120),
  label: z.string().trim().min(1).max(80),
  kind: z.enum(["list", "status"]),
  listId: z.string().min(1).nullable().optional(),
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
  role: z.enum(["normal", "done", "issue", "error"]).optional(),
  isDone: z.boolean().optional(),
  autoLabelId: z.string().trim().min(1).max(120).nullable().optional(),
  autoLabelMode: z.enum(["keep", "replace"]).optional(),
  useLabelAsStep: z.boolean().optional(),
  stepTypeId: z.string().trim().min(1).max(120).optional(),
  position: z.object({
    x: z.number().finite(),
    y: z.number().finite(),
  }),
});

const workflowEdgeSchema = z.object({
  id: z.string().trim().min(1).max(160),
  source: z.string().trim().min(1).max(120),
  target: z.string().trim().min(1).max(120),
  label: z.string().trim().max(80).optional(),
});

const boardWorkflowSchema = z.object({
  version: z.literal(1),
  nodes: z.array(workflowNodeSchema).min(1).max(80),
  edges: z.array(workflowEdgeSchema).max(240),
});

export async function createBoard(input: {
  workspaceId: string;
  name: string;
  coverPreset?: string;
  methodology?: z.infer<typeof methodologySchema>;
  visibility?: z.infer<typeof visibilitySchema>;
}): Promise<ActionResult<{ boardId: string; workspaceId: string }>> {
  return safeAction(async () => {
    const data = createBoardSchema.parse(input);
    const { user, workspace, membership } = await requireWorkspaceAccess(
      data.workspaceId,
      "MEMBER",
    );
    if (!workspace.membersCanCreateBoards && membership.role === "MEMBER") {
      throw new Error("Only workspace admins can create boards.");
    }

    const coverPreset = isCoverPreset(data.coverPreset ?? "")
      ? (data.coverPreset as string)
      : "orbit";
    const useCoverBackground = Boolean(data.coverPreset);
    const methodology = data.methodology ?? workspace.defaultMethodology;
    const visibility = data.visibility ?? workspace.defaultBoardVisibility;
    const profile = methodologyProfile(methodology);

    const board = await prisma.$transaction(async (tx) => {
      const created = await tx.board.create({
        data: {
          workspaceId: data.workspaceId,
          name: data.name,
          coverPreset,
          useCoverBackground,
          methodology,
          definitionOfDone: profile.defaultDefinitionOfDone,
          visibility,
          createdById: user.id,
        },
      });

      const listData: Array<{
        boardId: string;
        title: string;
        position: string;
        wipLimit: number | null;
      }> = [];
      let previousPosition: string | null = null;
      for (const template of profile.lists) {
        const position = generateKeyBetween(previousPosition, null);
        listData.push({
          boardId: created.id,
          title: template.title,
          position,
          wipLimit: template.wipLimit ?? null,
        });
        previousPosition = position;
      }
      if (listData.length > 0) {
        await tx.list.createMany({ data: listData });
      }

      await ensureDefaultLabelsForBoard(tx, created.id);

      return created;
    });

    await Promise.all([
      recordAudit({
        workspaceId: data.workspaceId,
        boardId: board.id,
        actorId: user.id,
        action: "board.created",
        entityType: "board",
        entityId: board.id,
        summary: `Created board “${board.name}”`,
      }),
      notifyWorkspace(data.workspaceId, user.id),
    ]);
    revalidatePath("/");
    revalidatePath("/boards");
    revalidatePath(`/w/${data.workspaceId}`);
    return { boardId: board.id, workspaceId: board.workspaceId };
  });
}

const trelloImportListSchema = z.object({
  id: z.string().min(1).max(120),
  title: z.string().trim().min(1).max(80),
  position: z.number().finite(),
  archived: z.boolean(),
});

const trelloImportLabelSchema = z.object({
  id: z.string().min(1).max(120),
  name: z.string().trim().min(1).max(40),
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
});

const trelloImportChecklistItemSchema = z.object({
  content: z.string().trim().min(1).max(300),
  done: z.boolean(),
});

const trelloImportChecklistSchema = z.object({
  title: z.string().trim().min(1).max(120),
  items: z
    .array(trelloImportChecklistItemSchema)
    .max(TRELLO_IMPORT_LIMITS.itemsPerChecklist),
});

const trelloImportAttachmentSchema = z.object({
  id: z.string().min(1).max(120),
  name: z.string().trim().min(1).max(200),
  mimeType: z.string().max(100).nullable(),
  url: z.string().url().max(2048),
  previewUrl: z.string().url().max(2048).nullable(),
});

const trelloAuthSchema = z.object({
  key: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .regex(/^[A-Za-z0-9]+$/, "Invalid Trello API key."),
  token: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .regex(/^[A-Za-z0-9]+$/, "Invalid Trello token."),
});

const trelloImportCardSchema = z.object({
  id: z.string().min(1).max(120),
  title: z.string().trim().min(1).max(250),
  description: z.string().max(10_000),
  listId: z.string().min(1).max(120),
  position: z.number().finite(),
  archived: z.boolean(),
  completed: z.boolean(),
  completedAt: z.string().max(40).nullable(),
  dueAt: z.string().max(40).nullable(),
  startAt: z.string().max(40).nullable(),
  labelIds: z.array(z.string().min(1).max(120)).max(50),
  memberIds: z.array(z.string().min(1).max(120)).max(50),
  checklists: z
    .array(trelloImportChecklistSchema)
    .max(TRELLO_IMPORT_LIMITS.checklistsPerCard),
  attachments: z.array(trelloImportAttachmentSchema).max(10),
});

const trelloImportSchema = z.object({
  workspaceId: z.string().min(1),
  name: boardName,
  lists: z
    .array(trelloImportListSchema)
    .min(1, "The board needs at least one list.")
    .max(TRELLO_IMPORT_LIMITS.lists),
  labels: z
    .array(trelloImportLabelSchema)
    .max(TRELLO_IMPORT_LIMITS.labels),
  cards: z.array(trelloImportCardSchema).max(TRELLO_IMPORT_LIMITS.cards),
  memberMap: z.record(
    z.string().min(1).max(120),
    z.string().min(1).max(120).nullable(),
  ),
  trelloAuth: trelloAuthSchema.optional(),
});

function uniqueById<T extends { id: string }>(entries: T[]) {
  const seen = new Set<string>();
  return entries.filter((entry) => {
    if (seen.has(entry.id)) return false;
    seen.add(entry.id);
    return true;
  });
}

function orderedPositions<T extends { id: string; position: number }>(
  entries: T[],
) {
  const positions = new Map<string, string>();
  let previous: string | null = null;
  for (const entry of [...entries].sort(
    (a, b) => a.position - b.position,
  )) {
    previous = generateKeyBetween(previous, null);
    positions.set(entry.id, previous);
  }
  return positions;
}

function importDate(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

async function insertInChunks<T>(
  rows: T[],
  insert: (chunk: T[]) => Promise<unknown>,
) {
  const chunkSize = 400;
  for (let index = 0; index < rows.length; index += chunkSize) {
    await insert(rows.slice(index, index + chunkSize));
  }
}

export async function getWorkspaceImportMembers(
  workspaceId: string,
): Promise<
  ActionResult<{
    currentUserId: string;
    canAddPeople: boolean;
    members: WorkspaceMemberOption[];
  }>
> {
  return safeAction(async () => {
    const data = z.string().min(1).parse(workspaceId);
    const { user, workspace, membership } = await requireWorkspaceAccess(data);
    const canAddPeople =
      membership.role !== "MEMBER" || workspace.membersCanInvite;
    const memberships = await prisma.workspaceMember.findMany({
      where: { workspaceId: data },
      select: {
        role: true,
        user: {
          select: { id: true, name: true, email: true, image: true },
        },
      },
    });
    const memberIds = new Set(memberships.map((entry) => entry.user.id));
    const directory = canAddPeople
      ? await prisma.user.findMany({
          orderBy: { name: "asc" },
          take: 500,
          select: { id: true, name: true, email: true, image: true },
        })
      : [];

    const members: WorkspaceMemberOption[] = [
      ...memberships.map((entry) => ({
        id: entry.user.id,
        name: entry.user.name,
        email: entry.user.email,
        image: entry.user.image,
        role: entry.role,
        isMember: true,
      })),
      ...directory
        .filter((entry) => !memberIds.has(entry.id))
        .map((entry) => ({
          id: entry.id,
          name: entry.name,
          email: entry.email,
          image: entry.image,
          role: null,
          isMember: false,
        })),
    ].sort((a, b) => {
      if (a.isMember !== b.isMember) return a.isMember ? -1 : 1;
      return (a.name ?? a.email ?? "").localeCompare(
        b.name ?? b.email ?? "",
        undefined,
        { sensitivity: "base" },
      );
    });

    return { currentUserId: user.id, canAddPeople, members };
  });
}

/**
 * Live Keycloak directory candidates for the import mapping. This is a
 * separate action so a slow or unavailable Keycloak never blocks the local
 * workspace member list.
 */
export async function getWorkspaceImportKeycloakMembers(
  workspaceId: string,
): Promise<ActionResult<WorkspaceMemberOption[]>> {
  return safeAction(async () => {
    const data = z.string().min(1).parse(workspaceId);
    const { workspace, membership } = await requireWorkspaceAccess(data);
    const canAddPeople =
      membership.role !== "MEMBER" || workspace.membersCanInvite;
    if (!canAddPeople) return [];

    const keycloakUsers = await searchKeycloakUsers("", 500);
    const [members, localUsers] = await Promise.all([
      prisma.workspaceMember.findMany({
        where: { workspaceId: data },
        select: { user: { select: { email: true } } },
      }),
      prisma.user.findMany({ select: { email: true } }),
    ]);
    const knownEmails = new Set(
      [...members.map((entry) => entry.user), ...localUsers]
        .map((entry) => entry.email?.trim().toLowerCase())
        .filter((email): email is string => Boolean(email)),
    );

    return keycloakUsers
      .filter((entry) => !knownEmails.has(entry.email.toLowerCase()))
      .map((entry) => ({
        id: `kc:${entry.id}`,
        name: entry.name,
        email: entry.email,
        image: null,
        role: null,
        isMember: false,
      }));
  });
}

export async function importTrelloBoard(input: {
  workspaceId: string;
  name: string;
  lists: TrelloImportList[];
  labels: TrelloImportLabel[];
  cards: TrelloImportCard[];
  memberMap: Record<string, string | null>;
  trelloAuth?: { key: string; token: string };
}): Promise<
  ActionResult<{
    boardId: string;
    workspaceId: string;
    lists: number;
    cards: number;
    archivedCards: number;
    labels: number;
    assignments: number;
    addedMembers: number;
    imagesImported: number;
    imagesSkipped: number;
    imagesNeedAuth: boolean;
  }>
> {
  return safeAction(async () => {
    const data = trelloImportSchema.parse(input);
    const { user, workspace, membership } = await requireWorkspaceAccess(
      data.workspaceId,
      "MEMBER",
    );
    if (!workspace.membersCanCreateBoards && membership.role === "MEMBER") {
      throw new Error("Only workspace admins can create boards.");
    }

    const workspaceMembers = await prisma.workspaceMember.findMany({
      where: { workspaceId: data.workspaceId },
      select: { userId: true },
    });
    const workspaceUserIds = new Set(
      workspaceMembers.map((member) => member.userId),
    );

    const mappedUsers = new Map<string, string>();
    const keycloakMappings: Array<{ trelloMemberId: string; keycloakId: string }> =
      [];
    for (const [trelloMemberId, userId] of Object.entries(data.memberMap)) {
      if (!userId) continue;
      if (userId.startsWith("kc:")) {
        keycloakMappings.push({
          trelloMemberId,
          keycloakId: userId.slice(3),
        });
      } else {
        mappedUsers.set(trelloMemberId, userId);
      }
    }

    for (const entry of keycloakMappings) {
      const keycloakUser = await getKeycloakUser(entry.keycloakId);
      if (!keycloakUser) {
        throw new Error(
          "Someone in the member mapping is no longer in Keycloak. Refresh and try again.",
        );
      }
      let localUser = await prisma.user.findFirst({
        where: {
          email: { equals: keycloakUser.email, mode: "insensitive" },
        },
        select: { id: true },
      });
      if (!localUser) {
        localUser = await prisma.user.create({
          data: {
            name: keycloakUser.name,
            email: keycloakUser.email,
            accounts: {
              create: {
                type: "oidc",
                provider: "keycloak",
                providerAccountId: keycloakUser.id,
              },
            },
          },
          select: { id: true },
        });
      } else {
        const existingAccount = await prisma.account.findFirst({
          where: { userId: localUser.id, provider: "keycloak" },
          select: { providerAccountId: true },
        });
        if (
          existingAccount &&
          existingAccount.providerAccountId !== keycloakUser.id
        ) {
          throw new Error(
            `“${keycloakUser.email}” is linked to a different Keycloak account.`,
          );
        }
        if (!existingAccount) {
          await prisma.account.create({
            data: {
              userId: localUser.id,
              type: "oidc",
              provider: "keycloak",
              providerAccountId: keycloakUser.id,
            },
          });
        }
      }
      mappedUsers.set(entry.trelloMemberId, localUser.id);
    }

    const mappedUserIds = [...new Set(mappedUsers.values())];
    const localUsers = mappedUserIds.length
      ? await prisma.user.findMany({
          where: { id: { in: mappedUserIds } },
          select: { id: true },
        })
      : [];
    const localUserIds = new Set(localUsers.map((entry) => entry.id));
    for (const userId of mappedUserIds) {
      if (!localUserIds.has(userId)) {
        throw new Error(
          "Someone in the member mapping is no longer available. Refresh and try again.",
        );
      }
    }

    const missingMembershipIds = mappedUserIds.filter(
      (userId) => !workspaceUserIds.has(userId),
    );
    const canAddPeople =
      membership.role !== "MEMBER" || workspace.membersCanInvite;
    if (missingMembershipIds.length > 0 && !canAddPeople) {
      throw new Error(
        "You cannot add people to this workspace. Ask an admin to invite them first.",
      );
    }

    const lists = uniqueById(data.lists).sort(
      (a, b) => a.position - b.position,
    );
    const labels = uniqueById(data.labels);
    const cards = uniqueById(data.cards);
    const openLists = lists.filter((list) => !list.archived);
    if (openLists.length === 0) {
      throw new Error("This board has no open lists to import.");
    }

    const profile = methodologyProfile("KANBAN");
    const now = new Date();
    const doneTrelloListId = trelloDoneListId(lists);

    const imported = await prisma.$transaction(
      async (tx) => {
        const board = await tx.board.create({
          data: {
            workspaceId: data.workspaceId,
            name: data.name,
            coverPreset: "orbit",
            methodology: "KANBAN",
            definitionOfDone: profile.defaultDefinitionOfDone,
            visibility: workspace.defaultBoardVisibility,
            createdById: user.id,
          },
        });

        if (missingMembershipIds.length > 0) {
          await tx.workspaceMember.createMany({
            data: missingMembershipIds.map((userId) => ({
              workspaceId: data.workspaceId,
              userId,
              role: "MEMBER" as const,
            })),
            skipDuplicates: true,
          });
        }

        const listIdByTrello = new Map<string, string>();
        const listPositions = orderedPositions(lists);
        const listRows: Prisma.ListCreateManyInput[] = lists.map((list) => {
          const id = randomUUID();
          const position = listPositions.get(list.id);
          if (!position) throw new Error("Could not order the imported lists.");
          listIdByTrello.set(list.id, id);
          return {
            id,
            boardId: board.id,
            title: list.title,
            position,
            archivedAt: list.archived ? now : null,
          };
        });
        await insertInChunks(listRows, (chunk) =>
          tx.list.createMany({ data: chunk }),
        );

        const workflowLists = openLists.map((list) => ({
          id: listIdByTrello.get(list.id) as string,
          title: list.title,
          color: null,
        }));
        const workflow = defaultWorkflow(workflowLists);
        const roleByLocalList = new Map(
          openLists.map((list) => [
            listIdByTrello.get(list.id) as string,
            trelloListRole(list.title),
          ]),
        );
        const doneLocalListId = doneTrelloListId
          ? (listIdByTrello.get(doneTrelloListId) ?? null)
          : null;
        for (const node of workflow.nodes) {
          if (node.kind !== "list" || !node.listId) continue;
          const role = roleByLocalList.get(node.listId);
          if (doneLocalListId) {
            node.role =
              node.listId === doneLocalListId
                ? "done"
                : role === "error"
                  ? "error"
                  : role === "issue"
                    ? "issue"
                    : "normal";
          } else if (role === "error" || role === "issue") {
            node.role = role;
          }
        }
        const roleColors = {
          done: "#22C55E",
          issue: "#F59E0B",
          error: "#EF4444",
        } as const;
        for (const node of workflow.nodes) {
          node.stepTypeId =
            node.role === "done"
              ? "done"
              : node.role === "issue"
                ? "issue"
                : node.role === "error"
                  ? "error"
                  : "standard";
          if (node.role === "normal") continue;
          node.color = roleColors[node.role];
        }
        await tx.board.update({
          where: { id: board.id },
          data: {
            workflow: serializeWorkflowForStorage(
              workflow,
            ) as unknown as Prisma.InputJsonValue,
          },
        });

        const labelIdByTrello = new Map<string, string>();
        const labelRows: Prisma.LabelCreateManyInput[] = labels.map(
          (label) => {
            const id = randomUUID();
            labelIdByTrello.set(label.id, id);
            return {
              id,
              boardId: board.id,
              name: label.name,
              color: label.color,
            };
          },
        );
        await insertInChunks(labelRows, (chunk) =>
          tx.label.createMany({ data: chunk }),
        );

        const cardPositions = new Map<string, string>();
        const cardsByList = new Map<string, TrelloImportCard[]>();
        for (const card of cards) {
          const listCards = cardsByList.get(card.listId) ?? [];
          listCards.push(card);
          cardsByList.set(card.listId, listCards);
        }
        for (const listCards of cardsByList.values()) {
          let previous: string | null = null;
          for (const card of [...listCards].sort(
            (a, b) => a.position - b.position,
          )) {
            previous = generateKeyBetween(previous, null);
            cardPositions.set(card.id, previous);
          }
        }

        const cardIdByTrello = new Map<string, string>();
        const cardRows: Prisma.CardCreateManyInput[] = [];
        const listArchived = new Map(
          lists.map((list) => [list.id, list.archived]),
        );
        for (const card of cards) {
          const listId = listIdByTrello.get(card.listId);
          if (!listId) continue;
          const id = randomUUID();
          const position = cardPositions.get(card.id);
          if (!position) throw new Error("Could not order the imported cards.");
          const completed = card.completed || card.listId === doneTrelloListId;
          const completedAt = completed
            ? (importDate(card.completedAt) ?? now)
            : null;
          cardIdByTrello.set(card.id, id);
          cardRows.push({
            id,
            boardId: board.id,
            listId,
            title: card.title,
            description: card.description,
            position,
            dueAt: importDate(card.dueAt),
            startDate: importDate(card.startAt),
            completed,
            completedAt,
            archivedAt:
              card.archived || listArchived.get(card.listId) ? now : null,
            createdById: user.id,
          });
        }
        await insertInChunks(cardRows, (chunk) =>
          tx.card.createMany({ data: chunk }),
        );

        const imagePlan: TrelloAttachmentPlanItem[] = [];
        const coverCards = new Set<string>();
        for (const card of cards) {
          const cardId = cardIdByTrello.get(card.id);
          if (!cardId) continue;
          for (const attachment of card.attachments) {
            const isCover = !coverCards.has(card.id);
            if (isCover) coverCards.add(card.id);
            imagePlan.push({ cardId, attachment, isCover });
          }
        }

        const cardLabelRows: Prisma.CardLabelCreateManyInput[] = [];
        const cardMemberRows: Prisma.CardMemberCreateManyInput[] = [];
        let assignments = 0;
        for (const card of cards) {
          const cardId = cardIdByTrello.get(card.id);
          if (!cardId) continue;

          const seenLabels = new Set<string>();
          for (const trelloLabelId of card.labelIds) {
            const labelId = labelIdByTrello.get(trelloLabelId);
            if (!labelId || seenLabels.has(labelId)) continue;
            seenLabels.add(labelId);
            cardLabelRows.push({ cardId, labelId });
          }

          const seenMembers = new Set<string>();
          for (const trelloMemberId of card.memberIds) {
            const userId = mappedUsers.get(trelloMemberId);
            if (!userId || seenMembers.has(userId)) continue;
            seenMembers.add(userId);
            cardMemberRows.push({ cardId, userId });
          }
          if (seenMembers.size > 0) assignments += 1;
        }
        await insertInChunks(cardLabelRows, (chunk) =>
          tx.cardLabel.createMany({ data: chunk }),
        );
        await insertInChunks(cardMemberRows, (chunk) =>
          tx.cardMember.createMany({ data: chunk }),
        );

        const checklistRows: Prisma.ChecklistCreateManyInput[] = [];
        const checklistItemRows: Prisma.ChecklistItemCreateManyInput[] = [];
        for (const card of cards) {
          const cardId = cardIdByTrello.get(card.id);
          if (!cardId) continue;
          let checklistPosition: string | null = null;
          for (const checklist of card.checklists) {
            checklistPosition = generateKeyBetween(checklistPosition, null);
            const checklistId = randomUUID();
            checklistRows.push({
              id: checklistId,
              cardId,
              title: checklist.title,
              position: checklistPosition,
            });
            let itemPosition: string | null = null;
            for (const item of checklist.items) {
              itemPosition = generateKeyBetween(itemPosition, null);
              checklistItemRows.push({
                id: randomUUID(),
                checklistId,
                content: item.content,
                done: item.done,
                position: itemPosition,
              });
            }
          }
        }
        await insertInChunks(checklistRows, (chunk) =>
          tx.checklist.createMany({ data: chunk }),
        );
        await insertInChunks(checklistItemRows, (chunk) =>
          tx.checklistItem.createMany({ data: chunk }),
        );

        return {
          boardId: board.id,
          workspaceId: board.workspaceId,
          lists: openLists.length,
          cards: cardRows.length,
          archivedCards: cardRows.filter((card) => card.archivedAt).length,
          labels: labelRows.length,
          assignments,
          addedMembers: missingMembershipIds.length,
          imagePlan,
        };
      },
      { maxWait: 10_000, timeout: 30_000 },
    );
    const { imagePlan, ...result } = imported;

    const images = await importTrelloImages({
      boardId: result.boardId,
      actorId: user.id,
      items: imagePlan,
      auth: data.trelloAuth,
    }).catch(() => ({
      imported: 0,
      skipped: imagePlan.length,
      needsAuth: !data.trelloAuth && imagePlan.length > 0,
    }));
    const importedResult = {
      ...result,
      imagesImported: images.imported,
      imagesSkipped: images.skipped,
      imagesNeedAuth: images.needsAuth,
    };

    await recordAudit({
      workspaceId: data.workspaceId,
      boardId: result.boardId,
      actorId: user.id,
      action: "board.imported",
      entityType: "board",
      entityId: result.boardId,
      summary: `Imported Trello board “${data.name}” (${importedResult.lists} lists, ${importedResult.cards} cards${importedResult.imagesImported > 0 ? `, ${importedResult.imagesImported} images` : ""})${importedResult.addedMembers > 0 ? `, added ${importedResult.addedMembers} people` : ""}`,
    });
    await Promise.all([
      notifyBoard(result.boardId, user.id),
      notifyWorkspace(data.workspaceId, user.id),
    ]);
    revalidatePath("/");
    revalidatePath("/boards");
    revalidatePath(`/b/${result.boardId}`);
    revalidatePath(`/w/${data.workspaceId}`);
    revalidatePath(`/w/${data.workspaceId}/members`);
    return importedResult;
  });
}

export async function updateBoard(input: {
  boardId: string;
  name?: string;
  coverPreset?: string;
  methodology?: z.infer<typeof methodologySchema>;
  visibility?: z.infer<typeof visibilitySchema>;
  defaultView?: z.infer<typeof boardViewSchema> | null;
  showCompletedByDefault?: boolean;
  useCoverBackground?: boolean;
  definitionOfDone?: string | null;
}): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = updateBoardSchema.parse(input);
    const { user, board } = await requireBoardAccess(data.boardId, "ADMIN");
    if (data.coverPreset && !isCoverPreset(data.coverPreset)) {
      throw new Error("Invalid cover preset.");
    }
    const previousCover = data.coverPreset ? board.coverImagePath : null;
    await prisma.board.update({
      where: { id: board.id },
      data: {
        ...(data.name ? { name: data.name } : {}),
        ...(data.coverPreset
          ? {
              coverPreset: data.coverPreset,
              coverType: "GRADIENT",
              coverImagePath: null,
            }
          : {}),
        ...(data.methodology ? { methodology: data.methodology } : {}),
        ...(data.visibility ? { visibility: data.visibility } : {}),
        ...(data.defaultView !== undefined
          ? { defaultView: data.defaultView }
          : {}),
        ...(data.showCompletedByDefault !== undefined
          ? { showCompletedByDefault: data.showCompletedByDefault }
          : {}),
        ...(data.useCoverBackground !== undefined
          ? { useCoverBackground: data.useCoverBackground }
          : {}),
        ...(data.definitionOfDone !== undefined
          ? { definitionOfDone: data.definitionOfDone }
          : {}),
      },
    });
    await recordAudit({
      workspaceId: board.workspaceId,
      boardId: board.id,
      actorId: user.id,
      action: "board.updated",
      entityType: "board",
      entityId: board.id,
      summary: data.visibility
        ? `Changed “${board.name}” visibility to ${data.visibility.toLowerCase()}`
        : `Updated board “${board.name}”`,
    });
    await Promise.all([
      notifyBoard(board.id, user.id),
      notifyWorkspace(board.workspaceId, user.id),
    ]);
    if (previousCover) {
      await deleteObject(previousCover).catch(() => undefined);
    }
    revalidatePath("/");
    revalidatePath("/boards");
    revalidatePath(`/b/${board.id}`);
    revalidatePath(`/share/${board.id}`);
    revalidatePath(`/w/${board.workspaceId}`);
    return undefined;
  });
}

export async function removeBoardLogo(
  boardId: string,
): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const id = z.string().min(1).parse(boardId);
    const { user, board, accessLevel } = await requireBoardAccess(id, "EDIT");
    if (board.createdById !== user.id && accessLevel !== "MANAGE") {
      throw new Error("You cannot change the board logo.");
    }

    const previousLogo = board.logoImagePath;
    if (previousLogo) {
      await prisma.board.update({
        where: { id: board.id },
        data: { logoImagePath: null },
      });
      await deleteObject(previousLogo).catch(() => undefined);
    }

    await recordAudit({
      workspaceId: board.workspaceId,
      boardId: board.id,
      actorId: user.id,
      action: "board.logo_removed",
      entityType: "board",
      entityId: board.id,
      summary: `Removed the logo from “${board.name}”`,
    });
    await notifyBoard(board.id, user.id);
    revalidatePath("/");
    revalidatePath("/boards");
    revalidatePath(`/b/${board.id}`);
    revalidatePath(`/w/${board.workspaceId}`);
    return undefined;
  });
}

export async function saveBoardWorkflow(input: {
  boardId: string;
  workflow: BoardWorkflow;
}): Promise<ActionResult<{ workflow: BoardWorkflow }>> {
  return safeAction(async () => {
    const data = z
      .object({
        boardId: z.string().min(1),
        workflow: boardWorkflowSchema,
      })
      .parse(input);
    const { user, board } = await requireBoardAccess(data.boardId, "ADMIN");

    const [lists, boardLabels, stepTypes] = await Promise.all([
      prisma.list.findMany({
        where: { boardId: board.id, archivedAt: null },
        orderBy: { position: "asc" },
        select: { id: true, title: true, color: true },
      }),
      prisma.label.findMany({
        where: { boardId: board.id },
        select: { id: true, name: true, color: true },
      }),
      prisma.boardStepType.findMany({
        where: { boardId: board.id },
        select: {
          id: true,
          name: true,
          description: true,
          icon: true,
          color: true,
          behaviors: true,
        },
      }),
    ]);
    const validStepTypeIds = new Set([
      "standard",
      "done",
      "issue",
      "blocked",
      "error",
      ...stepTypes.map((stepType) => stepType.id),
    ]);
    const sanitizedWorkflow = {
      ...data.workflow,
      nodes: data.workflow.nodes.map((node) => ({
        ...node,
        ...(node.stepTypeId && !validStepTypeIds.has(node.stepTypeId)
          ? { stepTypeId: undefined }
          : {}),
      })),
    };
    const normalizedWorkflow = normalizeWorkflow(
      sanitizedWorkflow,
      lists,
      stepTypes,
    );
    const workflow = syncWorkflowLabelLinks(normalizedWorkflow, boardLabels);

    await prisma.$transaction(async (tx) => {
      await ensureWorkflowRoleLabels(tx, board.id, workflow);
      await tx.board.update({
        where: { id: board.id },
        data: {
          workflow: serializeWorkflowForStorage(
            workflow,
          ) as unknown as Prisma.InputJsonValue,
        },
      });
    });
    await recordAudit({
      workspaceId: board.workspaceId,
      boardId: board.id,
      actorId: user.id,
      action: "board.workflow_updated",
      entityType: "board",
      entityId: board.id,
      summary: `Updated the workflow for “${board.name}”`,
    });
    await Promise.all([
      notifyBoard(board.id, user.id),
      notifyWorkspace(board.workspaceId, user.id),
    ]);
    revalidatePath(`/b/${board.id}`);
    revalidatePath(`/w/${board.workspaceId}`);
    return { workflow };
  });
}

export async function archiveBoard(
  boardId: string,
): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const { user, board } = await requireBoardAccess(boardId, "ADMIN");
    await prisma.board.update({
      where: { id: board.id },
      data: { archivedAt: new Date() },
    });
    await recordAudit({
      workspaceId: board.workspaceId,
      boardId: board.id,
      actorId: user.id,
      action: "board.archived",
      entityType: "board",
      entityId: board.id,
      summary: `Archived board “${board.name}”`,
    });
    await Promise.all([
      notifyBoard(board.id, user.id),
      notifyWorkspace(board.workspaceId, user.id),
    ]);
    revalidatePath("/");
    revalidatePath("/boards");
    revalidatePath(`/w/${board.workspaceId}`);
    revalidatePath(`/w/${board.workspaceId}/settings`);
    return undefined;
  });
}

export async function restoreBoard(
  boardId: string,
): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const { user, board } = await requireBoardAccess(boardId, "ADMIN");
    await prisma.board.update({
      where: { id: board.id },
      data: { archivedAt: null },
    });
    await recordAudit({
      workspaceId: board.workspaceId,
      boardId: board.id,
      actorId: user.id,
      action: "board.restored",
      entityType: "board",
      entityId: board.id,
      summary: `Restored board “${board.name}”`,
    });
    await Promise.all([
      notifyBoard(board.id, user.id),
      notifyWorkspace(board.workspaceId, user.id),
    ]);
    revalidatePath("/");
    revalidatePath("/boards");
    revalidatePath(`/w/${board.workspaceId}`);
    revalidatePath(`/w/${board.workspaceId}/settings`);
    return undefined;
  });
}

export async function deleteBoard(boardId: string): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const { user, board } = await requireBoardAccess(boardId, "ADMIN");
    await Promise.all([
      notifyBoard(board.id, user.id),
      notifyWorkspace(board.workspaceId, user.id),
    ]);
    await prisma.board.delete({ where: { id: board.id } });
    await deletePrefix(`boards/${board.id}/`).catch(() => undefined);
    revalidatePath("/");
    revalidatePath("/boards");
    revalidatePath(`/w/${board.workspaceId}`);
    return undefined;
  });
}

export async function recordBoardViewAction(
  boardId: string,
): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const { user, board } = await requireBoardAccess(boardId, "VIEW");
    await recordBoardView(board.id, user.id);
    return undefined;
  });
}

export async function toggleBoardStar(
  boardId: string,
): Promise<ActionResult<{ starred: boolean }>> {
  return safeAction(async () => {
    const { user, board } = await requireBoardAccess(boardId, "VIEW");
    const existing = await prisma.boardStar.findUnique({
      where: { userId_boardId: { userId: user.id, boardId: board.id } },
    });
    if (existing) {
      await prisma.boardStar.delete({
        where: { userId_boardId: { userId: user.id, boardId: board.id } },
      });
      revalidatePath("/");
      revalidatePath(`/b/${board.id}`);
      return { starred: false };
    }
    await prisma.boardStar.create({
      data: { userId: user.id, boardId: board.id },
    });
    revalidatePath("/");
    revalidatePath(`/b/${board.id}`);
    return { starred: true };
  });
}


export async function createMilestone(input: {
  boardId: string;
  name: string;
  date: string;
}): Promise<ActionResult<{ milestoneId: string }>> {
  return safeAction(async () => {
    const data = z
      .object({
        boardId: z.string().min(1),
        name: z.string().trim().min(1, "Milestone name is required").max(120),
        date: z.string().min(1),
      })
      .parse(input);
    const date = new Date(data.date);
    if (Number.isNaN(date.getTime())) throw new Error("Invalid milestone date.");
    const { user, board } = await requireBoardAccess(data.boardId, "ADMIN");
    const milestone = await prisma.milestone.create({
      data: { boardId: board.id, name: data.name, date },
    });
    await recordAudit({
      workspaceId: board.workspaceId,
      boardId: board.id,
      actorId: user.id,
      action: "milestone.created",
      entityType: "milestone",
      entityId: milestone.id,
      summary: `Added milestone “${milestone.name}”`,
    });
    await notifyBoard(board.id, user.id);
    await notifyWorkspace(board.workspaceId, user.id);
    return { milestoneId: milestone.id };
  });
}

export async function deleteMilestone(
  milestoneId: string,
): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = z.string().min(1).parse(milestoneId);
    const milestone = await prisma.milestone.findUnique({
      where: { id: data },
      select: { id: true, boardId: true, board: { select: { workspaceId: true } } },
    });
    if (!milestone) throw new Error("Milestone not found.");
    const { user } = await requireBoardAccess(milestone.boardId, "ADMIN");
    await prisma.milestone.delete({ where: { id: milestone.id } });
    await notifyBoard(milestone.boardId, user.id);
    await notifyWorkspace(milestone.board.workspaceId, user.id);
    return undefined;
  });
}
