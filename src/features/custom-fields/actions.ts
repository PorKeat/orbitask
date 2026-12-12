"use server";

import { generateKeyBetween } from "fractional-indexing";
import { z } from "zod";

import { safeAction } from "@/lib/actions";
import type { ActionResult } from "@/lib/action-state";
import { requireBoardAccess } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { notifyBoard } from "@/lib/realtime";

const fieldType = z.enum(["TEXT", "NUMBER", "SELECT"]);

const createFieldSchema = z.object({
  boardId: z.string().min(1),
  name: z.string().trim().min(1, "Field name is required").max(60),
  type: fieldType,
  options: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
});

const updateFieldSchema = z.object({
  fieldId: z.string().min(1),
  name: z.string().trim().min(1).max(60).optional(),
  options: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
});

const valueSchema = z.object({
  cardId: z.string().min(1),
  fieldId: z.string().min(1),
  value: z.string().max(500),
});

function cleanOptions(options: string[] | undefined) {
  if (!options) return [];
  return [...new Set(options.map((option) => option.trim()).filter(Boolean))];
}

export async function createCustomField(input: {
  boardId: string;
  name: string;
  type: "TEXT" | "NUMBER" | "SELECT";
  options?: string[];
}): Promise<ActionResult<{ fieldId: string }>> {
  return safeAction(async () => {
    const data = createFieldSchema.parse(input);
    const { user } = await requireBoardAccess(data.boardId, "ADMIN");
    const last = await prisma.customField.findFirst({
      where: { boardId: data.boardId },
      orderBy: { position: "desc" },
      select: { position: true },
    });
    const field = await prisma.customField.create({
      data: {
        boardId: data.boardId,
        name: data.name,
        type: data.type,
        options: data.type === "SELECT" ? cleanOptions(data.options) : [],
        position: generateKeyBetween(last?.position ?? null, null),
      },
    });
    await notifyBoard(data.boardId, user.id);
    return { fieldId: field.id };
  });
}

export async function updateCustomField(input: {
  fieldId: string;
  name?: string;
  options?: string[];
}): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = updateFieldSchema.parse(input);
    const field = await prisma.customField.findUnique({
      where: { id: data.fieldId },
      select: { id: true, boardId: true },
    });
    if (!field) throw new Error("Field not found.");
    const { user } = await requireBoardAccess(field.boardId, "ADMIN");
    await prisma.customField.update({
      where: { id: field.id },
      data: {
        ...(data.name ? { name: data.name } : {}),
        ...(data.options ? { options: cleanOptions(data.options) } : {}),
      },
    });
    await notifyBoard(field.boardId, user.id);
    return undefined;
  });
}

export async function deleteCustomField(
  fieldId: string,
): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const field = await prisma.customField.findUnique({
      where: { id: fieldId },
      select: { id: true, boardId: true },
    });
    if (!field) throw new Error("Field not found.");
    const { user } = await requireBoardAccess(field.boardId, "ADMIN");
    await prisma.customField.delete({ where: { id: field.id } });
    await notifyBoard(field.boardId, user.id);
    return undefined;
  });
}

export async function setCardCustomField(input: {
  cardId: string;
  fieldId: string;
  value: string;
}): Promise<ActionResult<undefined>> {
  return safeAction(async () => {
    const data = valueSchema.parse(input);
    const [card, field] = await Promise.all([
      prisma.card.findUnique({
        where: { id: data.cardId },
        select: { id: true, boardId: true },
      }),
      prisma.customField.findUnique({
        where: { id: data.fieldId },
        select: { id: true, boardId: true, type: true, options: true },
      }),
    ]);
    if (!card) throw new Error("Card not found.");
    if (!field || field.boardId !== card.boardId) {
      throw new Error("Field does not belong to this card's board.");
    }
    const { user } = await requireBoardAccess(card.boardId);

    const value = data.value.trim();
    if (field.type === "NUMBER" && value && Number.isNaN(Number(value))) {
      throw new Error("Enter a valid number.");
    }
    if (field.type === "SELECT" && value && !field.options.includes(value)) {
      throw new Error("Choose one of the field options.");
    }

    if (!value) {
      await prisma.cardCustomField.deleteMany({
        where: { cardId: card.id, fieldId: field.id },
      });
    } else {
      await prisma.cardCustomField.upsert({
        where: {
          cardId_fieldId: { cardId: card.id, fieldId: field.id },
        },
        create: { cardId: card.id, fieldId: field.id, value },
        update: { value },
      });
    }

    await notifyBoard(card.boardId, user.id);
    return undefined;
  });
}
