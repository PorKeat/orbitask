import "server-only";

import sharp from "sharp";

import { getObject, isMissingObject } from "@/lib/storage";

/**
 * Read an invite workspace logo directly from storage and inline it as a PNG
 * data URL. Invite pages and OpenGraph images are viewed by people who are not
 * workspace members, so they cannot use the authenticated logo route. Logos are
 * stored as WebP; PNG keeps them compatible with the OpenGraph renderer.
 */
export async function inviteLogoDataUrl(
  logoImagePath: string | null | undefined,
) {
  if (!logoImagePath) return null;
  try {
    const object = await getObject(logoImagePath);
    const png = await sharp(Buffer.from(object.bytes)).png().toBuffer();
    return `data:image/png;base64,${png.toString("base64")}`;
  } catch (error) {
    if (!isMissingObject(error)) {
      console.error("Invite workspace logo fetch failed", error);
    }
    return null;
  }
}
