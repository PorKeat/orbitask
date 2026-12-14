"use server";

import { cookies } from "next/headers";

import { auth, signOut } from "@/auth";
import { prisma } from "@/lib/db";

const SESSION_COOKIES = [
  "authjs.session-token",
  "__Secure-authjs.session-token",
] as const;

function keycloakLogoutUrl(idToken?: string | null) {
  const issuer = process.env.AUTH_KEYCLOAK_ISSUER?.replace(/\/$/, "");
  const clientId = process.env.AUTH_KEYCLOAK_ID;
  const appUrl = (
    process.env.AUTH_URL ??
    process.env.NEXTAUTH_URL ??
    "http://localhost:3000"
  ).replace(/\/$/, "");

  if (!issuer || !clientId) return `${appUrl}/login`;

  const url = new URL(`${issuer}/protocol/openid-connect/logout`);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("post_logout_redirect_uri", `${appUrl}/login`);
  if (idToken) url.searchParams.set("id_token_hint", idToken);
  return url.toString();
}

export async function signOutAction() {
  const session = await auth();
  const userId = session?.user?.id;

  let idToken: string | null = null;
  if (userId) {
    try {
      const account = await prisma.account.findFirst({
        where: { userId, provider: "keycloak" },
        select: { id_token: true },
      });
      idToken = account?.id_token ?? null;
    } catch (error) {
      console.error("Could not read the Keycloak account for sign-out", error);
    }
  }

  const logoutUrl = keycloakLogoutUrl(idToken);

  // This deletes the database session and lets Auth.js set its own clearing
  // cookie. We do not redirect from the action so the client can hard-navigate
  // to Keycloak and discard the Next.js router cache.
  await signOut({ redirect: false });

  // Belt and braces: clear both possible cookie names. Use an explicit
  // `secure` flag for the __Secure- cookie; Cloudflare reaches the origin over
  // HTTP, and a non-secure deletion is rejected by the browser for that prefix.
  const cookieStore = await cookies();
  for (const name of SESSION_COOKIES) {
    cookieStore.set(name, "", {
      path: "/",
      expires: new Date(0),
      httpOnly: true,
      sameSite: "lax",
      secure: name.startsWith("__Secure-"),
    });
  }

  return { logoutUrl };
}
