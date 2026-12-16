import { getObject, isMissingObject } from "@/lib/storage";
import { profileAvatarStorageKey } from "@/lib/profile";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ userId: string }> },
) {
  const { userId } = await params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(userId)) {
    return new Response("Not found", { status: 404 });
  }

  try {
    const object = await getObject(profileAvatarStorageKey(userId));
    return new Response(new Uint8Array(object.bytes), {
      headers: {
        "Content-Type": object.contentType,
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (isMissingObject(error)) {
      return new Response("Not found", { status: 404 });
    }
    console.error("Profile photo fetch failed", error);
    return new Response("Storage unavailable", { status: 500 });
  }
}
