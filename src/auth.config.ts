import type { NextAuthConfig } from "next-auth";

const isDev = process.env.NODE_ENV !== "production";

/** Edge-/Proxy-taugliche Basis ohne Datenbankzugriff. */
export const authConfig = {
  providers: [],
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  // Dev-Fallback, damit `npm run dev` ohne .env.local läuft. In Produktion ist AUTH_SECRET Pflicht.
  secret: process.env.AUTH_SECRET ?? (isDev ? "dev-only-insecure-secret-change-me" : undefined),
} satisfies NextAuthConfig;
