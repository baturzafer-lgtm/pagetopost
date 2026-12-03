import { randomBytes } from "node:crypto";
import { and, eq, lt } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Role, SocialAccount, SocialPlatform } from "@/lib/types";
import { decryptSecret, encryptSecret } from "./crypto";
import { canEditWorkspace } from "./permissions";
import { getSocialAdapter, sandboxSocialAdapter } from "./social/index";
import { pkcePair } from "./social/util";
import { PLATFORM_LABEL } from "./social/rules";
import type { AccountRef, SocialAdapter, SocialTokens } from "./social/types";
import type { Result } from "./workspaces";

const { socialAccounts, oauthStates } = schema;
const fail = (error: string) => ({ ok: false as const, error });
const STATE_TTL_MS = 10 * 60_000;
const REFRESH_MARGIN_MS = 5 * 60_000;
const NO_RIGHTS = "Nur Inhaber:in und Admins können Social Accounts verwalten.";

export const socialRedirectUri = (platform: SocialPlatform) => `${(process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "")}/api/social/callback/${platform}`;
const tokenContext = (workspaceId: string, platform: SocialPlatform) => `${workspaceId}:social:${platform}`;

type Row = typeof socialAccounts.$inferSelect;
const toAccount = (r: Row): SocialAccount => ({
  id: r.id, workspaceId: r.workspaceId, platform: r.platform, mode: r.mode, handle: r.handle,
  status: r.status, tokenExpiresAt: r.tokenExpiresAt, connectedAt: r.connectedAt,
});

export const listAccounts = (workspaceId: string): SocialAccount[] =>
  getDb().select().from(socialAccounts).where(eq(socialAccounts.workspaceId, workspaceId)).all().map(toAccount);

function upsert(workspaceId: string, platform: SocialPlatform, mode: "live" | "sandbox", handle: string, externalId: string, tokens: SocialTokens): SocialAccount {
  const db = getDb();
  const values = {
    mode, handle, externalId,
    encryptedTokens: encryptSecret(JSON.stringify(tokens), tokenContext(workspaceId, platform)),
    status: "connected" as const,
    tokenExpiresAt: tokens.expiresAt ?? null,
    connectedAt: new Date().toISOString(),
  };
  db.insert(socialAccounts)
    .values({ id: crypto.randomUUID(), workspaceId, platform, ...values })
    .onConflictDoUpdate({ target: [socialAccounts.workspaceId, socialAccounts.platform], set: values })
    .run();
  return toAccount(db.select().from(socialAccounts).where(and(eq(socialAccounts.workspaceId, workspaceId), eq(socialAccounts.platform, platform))).get()!);
}

/** Startet OAuth: speichert State + PKCE-Verifier und liefert die Autorisierungs-URL der Plattform. */
export function beginConnect(actor: { userId: string; role: Role; workspaceId: string }, platform: SocialPlatform, adapter: SocialAdapter = getSocialAdapter(platform)): Result<{ url: string }> {
  if (!canEditWorkspace(actor.role)) return fail(NO_RIGHTS);
  if (!adapter.isConfigured()) return fail(`${PLATFORM_LABEL[platform]} ist nicht eingerichtet (fehlende Developer-App-Zugangsdaten: ${adapter.envVars.join(", ")}). Du kannst stattdessen einen Mock-Kanal verbinden.`);
  const db = getDb();
  db.delete(oauthStates).where(lt(oauthStates.expiresAt, new Date().toISOString())).run();
  const state = randomBytes(24).toString("base64url");
  const { verifier, challenge } = pkcePair();
  db.insert(oauthStates).values({ state, workspaceId: actor.workspaceId, userId: actor.userId, platform, codeVerifier: verifier, expiresAt: new Date(Date.now() + STATE_TTL_MS).toISOString() }).run();
  return { ok: true, value: { url: adapter.authUrl({ state, redirectUri: socialRedirectUri(platform), codeChallenge: challenge }) } };
}

/** Schließt OAuth ab. State ist einmalig, an Nutzer, Workspace und Plattform gebunden. */
export async function completeConnect(
  ctx: { userId: string; role: Role; workspaceId: string }, platform: SocialPlatform, state: string, code: string,
  adapter: SocialAdapter = getSocialAdapter(platform),
): Promise<Result<SocialAccount>> {
  if (!canEditWorkspace(ctx.role)) return fail(NO_RIGHTS);
  const db = getDb();
  const row = db.select().from(oauthStates).where(eq(oauthStates.state, state)).get();
  if (row) db.delete(oauthStates).where(eq(oauthStates.state, state)).run();
  if (!row || row.userId !== ctx.userId || row.workspaceId !== ctx.workspaceId || row.platform !== platform || row.expiresAt < new Date().toISOString()) {
    return fail("Die Verbindung ist abgelaufen oder ungültig. Bitte starte sie erneut.");
  }
  if (!code) return fail("Die Plattform hat keinen Code geliefert.");
  try {
    const profile = await adapter.connect({ code, redirectUri: socialRedirectUri(platform), codeVerifier: row.codeVerifier });
    return { ok: true, value: upsert(ctx.workspaceId, platform, "live", profile.handle, profile.externalId, profile.tokens) };
  } catch (e) {
    return fail(e instanceof Error && e.message ? e.message.slice(0, 200) : "Verbindung fehlgeschlagen.");
  }
}

export function connectSandbox(role: Role, workspaceId: string, platform: SocialPlatform): Result<SocialAccount> {
  if (!canEditWorkspace(role)) return fail(NO_RIGHTS);
  return { ok: true, value: upsert(workspaceId, platform, "sandbox", `mock-${platform}`, `mock_${platform}`, { accessToken: "sandbox" }) };
}

export function disconnect(role: Role, workspaceId: string, platform: SocialPlatform): Result {
  if (!canEditWorkspace(role)) return fail(NO_RIGHTS);
  getDb().delete(socialAccounts).where(and(eq(socialAccounts.workspaceId, workspaceId), eq(socialAccounts.platform, platform))).run();
  return { ok: true };
}

export interface PublishTarget {
  ref: AccountRef;
  adapter: SocialAdapter;
  sandbox: boolean;
}

/** Lädt Konto + entschlüsselte Tokens, erneuert sie bei Bedarf. Bei Fehlschlag wird das Konto als „abgelaufen“ markiert. */
export async function loadPublishTarget(workspaceId: string, platform: SocialPlatform, adapterOverride?: SocialAdapter): Promise<Result<PublishTarget>> {
  const db = getDb();
  const row = db.select().from(socialAccounts).where(and(eq(socialAccounts.workspaceId, workspaceId), eq(socialAccounts.platform, platform))).get();
  if (!row) return fail(`${PLATFORM_LABEL[platform]} ist nicht verbunden.`);
  if (row.status === "expired") return fail(`Die Verbindung zu ${PLATFORM_LABEL[platform]} ist abgelaufen. Bitte unter „Kanäle verbinden“ neu verbinden.`);
  const sandbox = row.mode === "sandbox";
  const adapter = adapterOverride ?? (sandbox ? sandboxSocialAdapter(platform) : getSocialAdapter(platform));
  let tokens: SocialTokens;
  try {
    tokens = JSON.parse(decryptSecret(row.encryptedTokens, tokenContext(workspaceId, platform))) as SocialTokens;
  } catch {
    return fail("Die gespeicherten Zugangsdaten sind nicht lesbar. Bitte den Kanal neu verbinden.");
  }
  if (!sandbox && tokens.expiresAt && new Date(tokens.expiresAt).getTime() - Date.now() < REFRESH_MARGIN_MS) {
    try {
      if (!adapter.refresh) throw new Error("kein Refresh möglich");
      tokens = await adapter.refresh({ tokens, externalId: row.externalId });
      db.update(socialAccounts).set({ encryptedTokens: encryptSecret(JSON.stringify(tokens), tokenContext(workspaceId, platform)), tokenExpiresAt: tokens.expiresAt ?? null }).where(eq(socialAccounts.id, row.id)).run();
    } catch {
      db.update(socialAccounts).set({ status: "expired" }).where(eq(socialAccounts.id, row.id)).run();
      return fail(`Die Verbindung zu ${PLATFORM_LABEL[platform]} ist abgelaufen. Bitte neu verbinden.`);
    }
  }
  return { ok: true, value: { ref: { tokens, externalId: row.externalId }, adapter, sandbox } };
}
