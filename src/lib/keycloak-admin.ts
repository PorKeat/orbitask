import "server-only";

type KeycloakUserResponse = {
  id: string;
  username: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  enabled?: boolean;
};

export type KeycloakUser = {
  id: string;
  username: string;
  email: string;
  name: string;
};

type TokenCache = {
  accessToken: string;
  expiresAt: number;
};

let tokenCache: TokenCache | null = null;

function keycloakTarget() {
  const issuer = process.env.AUTH_KEYCLOAK_ISSUER;
  if (!issuer) throw new Error("Keycloak issuer is not configured.");

  const url = new URL(issuer);
  const marker = "/realms/";
  const markerIndex = url.pathname.indexOf(marker);
  if (markerIndex === -1) throw new Error("Keycloak issuer is invalid.");

  const realm = url.pathname
    .slice(markerIndex + marker.length)
    .split("/")[0];
  if (!realm) throw new Error("Keycloak realm is invalid.");

  return {
    adminUrl: (process.env.KEYCLOAK_ADMIN_URL ?? url.origin).replace(/\/$/, ""),
    realm,
  };
}

async function getAdminToken() {
  if (tokenCache && tokenCache.expiresAt > Date.now() + 30_000) {
    return tokenCache.accessToken;
  }

  const { adminUrl } = keycloakTarget();
  const adminRealm = process.env.KEYCLOAK_ADMIN_REALM ?? "master";
  const username = process.env.KEYCLOAK_ADMIN_USERNAME;
  const password = process.env.KEYCLOAK_ADMIN_PASSWORD;

  if (!username || !password) {
    throw new Error("Keycloak admin credentials are not configured.");
  }

  const response = await fetch(
    `${adminUrl}/realms/${adminRealm}/protocol/openid-connect/token`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "password",
        client_id: "admin-cli",
        username,
        password,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    },
  );

  if (!response.ok) {
    throw new Error("Could not authenticate with Keycloak.");
  }

  const data = (await response.json()) as {
    access_token: string;
    expires_in: number;
  };

  tokenCache = {
    accessToken: data.access_token,
    expiresAt: Date.now() + data.expires_in * 1000,
  };

  return data.access_token;
}

async function adminRequest(path: string, method = "GET") {
  const { adminUrl, realm } = keycloakTarget();
  const token = await getAdminToken();
  const response = await fetch(
    `${adminUrl}/admin/realms/${realm}${path}`,
    {
      method,
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    },
  );

  if (!response.ok) {
    throw new Error("Keycloak could not complete the user request.");
  }

  return response;
}

export async function removeKeycloakSession(
  keycloakUserId: string,
  sessionId: string | null,
): Promise<boolean> {
  try {
    if (sessionId) {
      const sessionsResponse = await adminRequest(
        `/users/${encodeURIComponent(keycloakUserId)}/sessions`,
      );
      const sessions = (await sessionsResponse.json()) as Array<{
        id?: string;
      }>;

      if (sessions.some((session) => session.id === sessionId)) {
        await adminRequest(
          `/sessions/${encodeURIComponent(sessionId)}`,
          "DELETE",
        );
        return true;
      }
    }

    // No usable session id, or it is no longer active. A newer Keycloak SSO
    // session may still be alive in this browser, so end the user's sessions
    // rather than leaving a silent SSO session behind.
    await adminRequest(
      `/users/${encodeURIComponent(keycloakUserId)}/logout`,
      "POST",
    );
    return true;
  } catch (error) {
    console.error("Could not end the Keycloak session", error);
    return false;
  }
}

function toUser(user: KeycloakUserResponse): KeycloakUser | null {
  if (!user.email || user.enabled === false) return null;
  return {
    id: user.id,
    username: user.username,
    email: user.email.toLowerCase(),
    name:
      [user.firstName, user.lastName].filter(Boolean).join(" ") ||
      user.username,
  };
}

export async function searchKeycloakUsers(
  query: string,
  limit = 10,
): Promise<KeycloakUser[]> {
  const params = new URLSearchParams({
    search: query,
    max: String(limit),
    briefRepresentation: "true",
  });
  const response = await adminRequest(`/users?${params.toString()}`);
  const users = (await response.json()) as KeycloakUserResponse[];
  return users
    .map(toUser)
    .filter((user): user is KeycloakUser => Boolean(user));
}

export async function getKeycloakUser(
  userId: string,
): Promise<KeycloakUser | null> {
  const response = await adminRequest(
    `/users/${encodeURIComponent(userId)}`,
  );
  const user = (await response.json()) as KeycloakUserResponse;
  return toUser(user);
}
