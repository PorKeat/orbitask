import { fileTypeFromBuffer } from "file-type";
import { revalidatePath } from "next/cache";
import { NextRequest } from "next/server";
import sharp from "sharp";

import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import {
  PROFILE_PHOTO_MAX_BYTES,
  profileAvatarStorageKey,
  profileAvatarUrl,
} from "@/lib/profile";
import { notifyUser } from "@/lib/realtime";
import { putObject } from "@/lib/storage";

export const runtime = "nodejs";

const IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

export async function POST(request: NextRequest) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    return Response.json({ error: "Choose a profile photo." }, { status: 400 });
  }
  if (!file.size || file.size > PROFILE_PHOTO_MAX_BYTES) {
    return Response.json(
      { error: "Profile photos must be 15 MB or smaller." },
      { status: 400 },
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const detected = await fileTypeFromBuffer(buffer);
  if (!detected || !IMAGE_TYPES.has(detected.mime)) {
    return Response.json(
      { error: "Use a PNG, JPG, WebP, or GIF image." },
      { status: 415 },
    );
  }

  try {
    const output = await sharp(buffer)
      .rotate()
      .resize({
        width: 512,
        height: 512,
        fit: "cover",
        position: "centre",
      })
      .webp({ quality: 88 })
      .toBuffer();
    await putObject(
      profileAvatarStorageKey(userId),
      output,
      "image/webp",
    );
    const image = profileAvatarUrl(userId, Date.now());
    await prisma.user.update({
      where: { id: userId },
      data: { image },
    });
    revalidatePath("/", "layout");
    await notifyUser(userId, userId);
    return Response.json({ image });
  } catch (error) {
    console.error("Profile photo upload failed", error);
    return Response.json(
      { error: "The photo could not be stored. Try again." },
      { status: 500 },
    );
  }
}
