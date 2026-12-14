import "server-only";

export const KEYCLOAK_SID_COOKIE = "orbitask.kc_sid";

function decodeIdTokenPayload(
  idToken?: string | null,
): Record<string, unknown> | null {
  if (!idToken) return null;
  const payload = idToken.split(".")[1];
  if (!payload) return null;

  try {
    return JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    ) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * Keycloak puts the SSO session id in the ID token (`sid`, and older realms
 * expose it as `session_state`). It can be used to end exactly that browser
 * session through the Admin API, without the logout confirmation screen.
 */
export function keycloakSessionIdFromIdToken(
  idToken?: string | null,
): string | null {
  const payload = decodeIdTokenPayload(idToken);
  if (!payload) return null;

  for (const key of ["sid", "session_state"] as const) {
    const value = payload[key];
    if (typeof value === "string" && value.length > 0) return value;
  }

  return null;
}

export function isKeycloakIdTokenFresh(
  idToken?: string | null,
  skewSeconds = 15,
): boolean {
  const payload = decodeIdTokenPayload(idToken);
  if (!payload || typeof payload.exp !== "number") return false;
  return payload.exp * 1000 > Date.now() + skewSeconds * 1000;
}
