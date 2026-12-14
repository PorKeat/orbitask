import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  isKeycloakIdTokenFresh,
  keycloakSessionIdFromIdToken,
} from "@/lib/keycloak-session";

function idToken(payload: Record<string, unknown>) {
  const encode = (value: Record<string, unknown>) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${encode({ alg: "RS256", typ: "JWT" })}.${encode(payload)}.signature`;
}

describe("Keycloak session helpers", () => {
  it("reads the SSO session id from a Keycloak ID token", () => {
    expect(keycloakSessionIdFromIdToken(idToken({ sid: "session-1" }))).toBe(
      "session-1",
    );
  });

  it("falls back to the legacy session_state claim", () => {
    expect(
      keycloakSessionIdFromIdToken(idToken({ session_state: "legacy-1" })),
    ).toBe("legacy-1");
  });

  it("ignores malformed or missing ID tokens", () => {
    expect(keycloakSessionIdFromIdToken(null)).toBeNull();
    expect(keycloakSessionIdFromIdToken("not-a-jwt")).toBeNull();
    expect(keycloakSessionIdFromIdToken(idToken({ sid: 42 }))).toBeNull();
  });

  it("only accepts ID tokens that have not expired", () => {
    const now = Math.floor(Date.now() / 1000);
    expect(isKeycloakIdTokenFresh(idToken({ exp: now + 60 }))).toBe(true);
    expect(isKeycloakIdTokenFresh(idToken({ exp: now - 60 }))).toBe(false);
    expect(isKeycloakIdTokenFresh(idToken({}))).toBe(false);
  });
});
