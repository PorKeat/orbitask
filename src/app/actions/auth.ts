"use server";

import { cookies } from "next/headers";

import { auth, signOut } from "@/auth";
import { prisma } from "@/lib/db";
import { removeKeycloakSession } from "@/lib/keycloak-admin";
import {
  KEYCLOAK_SID_COOKIE,
  isKeycloakIdTokenFresh,
  keycloakSessionIdFromIdToken,
} from "@/lib/keycloak-session";

const SESSION_COOKIES = [
  "authjs.session-token",
  "__Secure-authjs.session-token",
] as const;

function appUrl() {
  return (
    process.env.AUTH_URL ??
    process.env.NEXTAUTH_URL ??
    "http://localhost:3000"
  ).replace(/\/$/, "");
}

function keycloakLogoutUrl(idToken?: string | null) {
  const issuer = process.env.AUTH_KEYCLOAK_ISSUER?.replace(/\/$/, "");
  const clientId = process.env.AUTH_KEYCLOAK_ID;

  if (!issuer || !clientId) return `${appUrl()}/login`;

  const url = new URL(`${issuer}/protocol/openid-connect/logout`);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("post_logout_redirect_uri", `${appUrl()}/login`);
  if (idToken) url.searchParams.set("id_token_hint", idToken);
  return url.toString();
}

type RefreshedTokens = {
  id_token: string;
  refresh_token?: string;
  expires_in?: number;
};

async function refreshKeycloakTokens(
  refreshToken: string,
): Promise<RefreshedTokens | null> {
  const issuer = process.env.AUTH_KEYCLOAK_ISSUER?.replace(/\/$/, "");
  const clientId = process.env.AUTH_KEYCLOAK_ID;
  const clientSecret = process.env.AUTH_KEYCLOAK_SECRET;
  if (!issuer || !clientId || !clientSecret) return null;

  try {
    const response = await fetch(`${issuer}/protocol/openid-connect/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) return null;

    const data = (await response.json()) as {
      id_token?: unknown;
      refresh_token?: unknown;
      expires_in?: unknown;
    };
    if (typeof data.id_token !== "string") return null;

    return {
      id_token: data.id_token,
      refresh_token:
        typeof data.refresh_token === "string"
          ? data.refresh_token
          : undefined,
      expires_in:
        typeof data.expires_in === "number" ? data.expires_in : undefined,
    };
  } catch (error) {
    console.error("Could not refresh the Keycloak session", error);
    return null;
  }
}

export async function signOutAction() {
  const session = await auth();
  const userId = session?.user?.id;

  let account: {
    providerAccountId: string;
    id_token: string | null;
    refresh_token: string | null;
    session_state: string | null;
  } | null = null;

  if (userId) {
    try {
      account = await prisma.account.findFirst({
        where: { userId, provider: "keycloak" },
        select: {
          providerAccountId: true,
          id_token: true,
          refresh_token: true,
          session_state: true,
        },
      });
    } catch (error) {
      console.error("Could not read the Keycloak account for sign-out", error);
    }
  }

  const cookieStore = await cookies();
  const cookieSessionId = cookieStore.get(KEYCLOAK_SID_COOKIE)?.value ?? null;
  let logoutUrl = `${appUrl()}/login`;

  if (account) {
    const keycloakSessionId =
      cookieSessionId ??
      account.session_state ??
      keycloakSessionIdFromIdToken(account.id_token);

    // Ending the SSO session through the Admin API skips Keycloak's "Do you
    // want to log out?" confirmation, which appears whenever the stored ID
    // token is too old to use as an id_token_hint.
    const sessionEnded = await removeKeycloakSession(
      account.providerAccountId,
      keycloakSessionId,
    );

    if (!sessionEnded) {
      let idToken = isKeycloakIdTokenFresh(account.id_token)
        ? account.id_token
        : null;

      if (!idToken && account.refresh_token) {
        const refreshed = await refreshKeycloakTokens(account.refresh_token);
        if (refreshed) {
          idToken = refreshed.id_token;
          try {
            await prisma.account.update({
              where: {
                provider_providerAccountId: {
                  provider: "keycloak",
                  providerAccountId: account.providerAccountId,
                },
              },
              data: {
                id_token: refreshed.id_token,
                refresh_token:
                  refreshed.refresh_token ?? account.refresh_token,
                expires_at: refreshed.expires_in
                  ? Math.floor(Date.now() / 1000) + refreshed.expires_in
                  : undefined,
              },
            });
          } catch (error) {
            console.error("Could not store the refreshed Keycloak tokens", error);
          }
        }
      }

      logoutUrl = keycloakLogoutUrl(idToken);
    }
  }

  // This deletes the database session and lets Auth.js set its own clearing
  // cookie. We do not redirect from the action so the client can hard-navigate
  // to Keycloak and discard the Next.js router cache.
  await signOut({ redirect: false });

  // Belt and braces: clear both possible cookie names. Use an explicit
  // `secure` flag for the __Secure- cookie; Cloudflare reaches the origin over
  // HTTP, and a non-secure deletion is rejected by the browser for that prefix.
  for (const name of SESSION_COOKIES) {
    cookieStore.set(name, "", {
      path: "/",
      expires: new Date(0),
      httpOnly: true,
      sameSite: "lax",
      secure: name.startsWith("__Secure-"),
    });
  }
  cookieStore.delete(KEYCLOAK_SID_COOKIE);

  return { logoutUrl };
}
