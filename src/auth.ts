import NextAuth from "next-auth";
import Keycloak from "next-auth/providers/keycloak";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { cookies } from "next/headers";

import { prisma } from "@/lib/db";
import {
  KEYCLOAK_SID_COOKIE,
  keycloakSessionIdFromIdToken,
} from "@/lib/keycloak-session";

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  session: { strategy: "database" },
  trustHost: true,
  providers: [
    Keycloak({
      clientId: process.env.AUTH_KEYCLOAK_ID,
      clientSecret: process.env.AUTH_KEYCLOAK_SECRET,
      issuer: process.env.AUTH_KEYCLOAK_ISSUER,
    }),
  ],
  pages: {
    signIn: "/login",
  },
  events: {
    async signIn({ account }) {
      if (account?.provider !== "keycloak") return;

      // The database adapter only links the account on first sign-in, so
      // refresh the stored tokens on every login. Older tokens make Keycloak
      // fall back to its logout confirmation screen.
      try {
        await prisma.account.update({
          where: {
            provider_providerAccountId: {
              provider: "keycloak",
              providerAccountId: account.providerAccountId,
            },
          },
          data: {
            ...(account.access_token
              ? { access_token: account.access_token }
              : {}),
            ...(account.refresh_token
              ? { refresh_token: account.refresh_token }
              : {}),
            ...(typeof account.expires_at === "number"
              ? { expires_at: account.expires_at }
              : {}),
            ...(account.token_type
              ? { token_type: account.token_type }
              : {}),
            ...(account.scope ? { scope: account.scope } : {}),
            ...(account.id_token ? { id_token: account.id_token } : {}),
            ...(typeof account.session_state === "string"
              ? { session_state: account.session_state }
              : {}),
          },
        });
      } catch (error) {
        console.error("Could not refresh the stored Keycloak tokens", error);
      }

      const sessionId =
        keycloakSessionIdFromIdToken(account.id_token) ??
        (typeof account.session_state === "string"
          ? account.session_state
          : null);
      if (!sessionId) return;

      try {
        const cookieStore = await cookies();
        cookieStore.set(KEYCLOAK_SID_COOKIE, sessionId, {
          path: "/",
          httpOnly: true,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
          maxAge: 60 * 60 * 12,
        });
      } catch (error) {
        console.error("Could not remember the Keycloak session", error);
      }
    },
  },
  callbacks: {
    session({ session, user }) {
      if (session.user) {
        session.user.id = user.id;
      }
      return session;
    },
  },
});
