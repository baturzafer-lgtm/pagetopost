import NextAuth, { type NextAuthConfig } from "next-auth";
import Apple from "next-auth/providers/apple";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { z } from "zod";
import { authConfig } from "./auth.config";
import { authenticate, upsertOAuthUser } from "./server/users";

export const OAUTH_PROVIDERS = [
  { id: "google", label: "Google", enabled: Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET) },
  { id: "apple", label: "Apple", enabled: Boolean(process.env.AUTH_APPLE_ID && process.env.AUTH_APPLE_SECRET) },
] as const;

const credentialsSchema = z.object({ email: z.email(), password: z.string().min(1) });

const providers: NextAuthConfig["providers"] = [
  Credentials({
    credentials: { email: {}, password: {} },
    async authorize(raw) {
      const parsed = credentialsSchema.safeParse(raw);
      if (!parsed.success) return null;
      const user = await authenticate(parsed.data.email, parsed.data.password);
      return user ? { id: user.id, email: user.email, name: user.name } : null;
    },
  }),
];
if (OAUTH_PROVIDERS[0].enabled) providers.push(Google);
if (OAUTH_PROVIDERS[1].enabled) providers.push(Apple);

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers,
  callbacks: {
    signIn({ account, profile }) {
      if (account?.provider === "credentials") return true;
      // Nur verifizierte Provider-Adressen, damit keine fremden Konten übernommen werden.
      const verified = profile?.email_verified;
      return Boolean(profile?.email) && verified !== false && String(verified) !== "false";
    },
    jwt({ token, user, account, profile }) {
      if (account && user) {
        if (account.provider === "credentials") {
          token.uid = user.id;
        } else if (profile?.email) {
          token.uid = upsertOAuthUser({ email: profile.email, name: profile.name ?? user.name }).id;
        }
      }
      return token;
    },
    session({ session, token }) {
      if (token.uid) session.user.id = token.uid;
      return session;
    },
  },
});
