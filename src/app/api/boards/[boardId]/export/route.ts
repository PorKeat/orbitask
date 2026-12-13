import { NextRequest } from "next/server";

import { auth } from "@/auth";
import { getBoardAccess } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { getBoardExportData } from "@/lib/queries";

export const runtime = "nodejs";

const EXPORT_LIMIT = 10;
const EXPORT_WINDOW_MS = 60 * 60 * 1000;

function slug(value: string) {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "board"
  );
}

function csvCell(value: unknown) {
  let text = value == null ? "" : String(value);
  // Prevent spreadsheet formula injection in exported cells.
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  return `"${text.replaceAll('"', '""')}"`;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ boardId: string }> },
) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return new Response("Unauthorized", { status: 401 });

  const { boardId } = await params;
  const access = await getBoardAccess(userId, boardId);
  if (!access) return new Response("Forbidden", { status: 403 });

  const format = request.nextUrl.searchParams.get("format") ?? "json";
  if (format !== "json" && format !== "csv") {
    return new Response("Unsupported export format.", { status: 400 });
  }

  const recent = await prisma.auditEvent.count({
    where: {
      actorId: userId,
      action: "board.exported",
      createdAt: { gt: new Date(Date.now() - EXPORT_WINDOW_MS) },
    },
  });
  if (recent >= EXPORT_LIMIT) {
    return new Response("Too many exports. Try again later.", { status: 429 });
  }

  const board = await getBoardExportData(boardId);
  if (!board || board.archivedAt) {
    return new Response("Board not found.", { status: 404 });
  }

  const exportedAt = new Date().toISOString();
  const fileName = `${slug(board.name)}-${exportedAt.slice(0, 10)}`;

  await recordAudit({
    workspaceId: board.workspace.id,
    boardId: board.id,
    actorId: userId,
    action: "board.exported",
    entityType: "board",
    entityId: board.id,
    summary: `Exported board “${board.name}” as ${format.toUpperCase()}`,
  });

  if (format === "json") {
    const payload = {
      format: "orbitask-board-export",
      version: 1,
      exportedAt,
      board: {
        ...board,
        cards: board.cards.map((card) => ({
          ...card,
          attachments: card.attachments.map((attachment) => ({
            ...attachment,
            url: `/api/files/${attachment.id}`,
          })),
        })),
      },
    };
    return new Response(JSON.stringify(payload, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${fileName}.json"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  const lists = new Map(board.lists.map((list) => [list.id, list.title]));
  const sprints = new Map(board.sprints.map((sprint) => [sprint.id, sprint.name]));
  const milestones = new Map(
    board.milestones.map((milestone) => [milestone.id, milestone.name]),
  );
  const cardsById = new Map(board.cards.map((card) => [card.id, card.title]));

  const header = [
    "List",
    "Title",
    "Description",
    "Acceptance Criteria",
    "Status",
    "Archived",
    "Priority",
    "Due",
    "Start",
    "Completed At",
    "Story Points",
    "Sprint",
    "Milestone",
    "Parent",
    "Labels",
    "Assignees",
    "Checklist Done",
    "Checklist Total",
    "Created",
    "Updated",
  ];

  const rows = board.cards.map((card) => {
    const checklist = card.checklists.flatMap((item) => item.items);
    return [
      lists.get(card.listId) ?? "",
      card.title,
      card.description,
      card.acceptanceCriteria ?? "",
      card.completed ? "Done" : "Open",
      card.archivedAt ? card.archivedAt.toISOString() : "",
      card.priority,
      card.dueAt?.toISOString() ?? "",
      card.startDate?.toISOString() ?? "",
      card.completedAt?.toISOString() ?? "",
      card.storyPoints ?? "",
      card.sprintId ? (sprints.get(card.sprintId) ?? "") : "",
      card.milestoneId ? (milestones.get(card.milestoneId) ?? "") : "",
      card.parentId ? (cardsById.get(card.parentId) ?? "") : "",
      card.labels.map((entry) => entry.label.name).join(", "),
      card.members
        .map((entry) => entry.user.name ?? entry.user.email ?? "")
        .join(", "),
      checklist.filter((item) => item.done).length,
      checklist.length,
      card.createdAt.toISOString(),
      card.updatedAt.toISOString(),
    ]
      .map(csvCell)
      .join(",");
  });

  const csv = `\uFEFF${[header.map(csvCell).join(","), ...rows].join("\r\n")}`;
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileName}.csv"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
