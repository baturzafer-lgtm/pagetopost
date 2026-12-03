import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { AiKeyInfo, AiProviderId, Role } from "@/lib/types";
import { getAdapter, isAiProviderId } from "./ai";
import { decryptSecret, encryptSecret, maskSecret } from "./crypto";
import { canEditWorkspace } from "./permissions";
import type { Result } from "./workspaces";

const { aiKeys } = schema;
const fail = (error: string) => ({ ok: false as const, error });
const context = (workspaceId: string, provider: AiProviderId) => `${workspaceId}:${provider}`;

type Row = typeof aiKeys.$inferSelect;
/** Bewusst ohne `encryptedKey`: Diese Form darf an Clients gehen. */
const toInfo = (r: Row): AiKeyInfo => ({
  id: r.id,
  workspaceId: r.workspaceId,
  provider: r.provider,
  maskedKey: r.maskedKey,
  status: r.status,
  lastTestedAt: r.lastTestedAt,
  lastTestMessage: r.lastTestMessage,
});

const KEY_RE = /^[\x21-\x7e]{8,400}$/;

export function listKeys(workspaceId: string): AiKeyInfo[] {
  return getDb().select().from(aiKeys).where(eq(aiKeys.workspaceId, workspaceId)).all().map(toInfo);
}

export function saveKey(role: Role, workspaceId: string, provider: string, plain: string): Result<AiKeyInfo> {
  if (!canEditWorkspace(role)) return fail("Nur Inhaber:in und Admins können KI-Keys verwalten.");
  if (!isAiProviderId(provider)) return fail("Unbekannter Anbieter.");
  const key = plain.trim();
  if (!KEY_RE.test(key)) return fail("Der Key sieht ungültig aus (8–400 Zeichen, keine Leerzeichen).");
  const now = new Date().toISOString();
  const values = {
    encryptedKey: encryptSecret(key, context(workspaceId, provider)),
    maskedKey: maskSecret(key),
    status: "untested" as const,
    lastTestedAt: null,
    lastTestMessage: null,
    updatedAt: now,
  };
  const db = getDb();
  db.insert(aiKeys)
    .values({ id: crypto.randomUUID(), workspaceId, provider, createdAt: now, ...values })
    .onConflictDoUpdate({ target: [aiKeys.workspaceId, aiKeys.provider], set: values })
    .run();
  const row = db.select().from(aiKeys).where(and(eq(aiKeys.workspaceId, workspaceId), eq(aiKeys.provider, provider))).get()!;
  return { ok: true, value: toInfo(row) };
}

export function deleteKey(role: Role, workspaceId: string, provider: string): Result {
  if (!canEditWorkspace(role)) return fail("Nur Inhaber:in und Admins können KI-Keys verwalten.");
  if (!isAiProviderId(provider)) return fail("Unbekannter Anbieter.");
  getDb().delete(aiKeys).where(and(eq(aiKeys.workspaceId, workspaceId), eq(aiKeys.provider, provider))).run();
  return { ok: true };
}

/** Nur serverintern: entschlüsselter Key, oder null wenn keiner hinterlegt/lesbar ist. */
export function getPlainKey(workspaceId: string, provider: AiProviderId): string | null {
  const row = getDb().select().from(aiKeys).where(and(eq(aiKeys.workspaceId, workspaceId), eq(aiKeys.provider, provider))).get();
  if (!row) return null;
  try {
    return decryptSecret(row.encryptedKey, context(workspaceId, provider));
  } catch {
    return null;
  }
}

export async function testStoredKey(role: Role, workspaceId: string, provider: string): Promise<Result<AiKeyInfo>> {
  if (!canEditWorkspace(role)) return fail("Nur Inhaber:in und Admins können KI-Keys verwalten.");
  if (!isAiProviderId(provider)) return fail("Unbekannter Anbieter.");
  const key = getPlainKey(workspaceId, provider);
  if (!key) return fail("Für diesen Anbieter ist kein lesbarer Key hinterlegt. Bitte neu speichern.");
  let result: { ok: boolean; message: string };
  try {
    result = await getAdapter(provider).testKey(key);
  } catch {
    result = { ok: false, message: "Test fehlgeschlagen." };
  }
  const db = getDb();
  db.update(aiKeys)
    .set({ status: result.ok ? "valid" : "invalid", lastTestedAt: new Date().toISOString(), lastTestMessage: result.message })
    .where(and(eq(aiKeys.workspaceId, workspaceId), eq(aiKeys.provider, provider)))
    .run();
  const row = db.select().from(aiKeys).where(and(eq(aiKeys.workspaceId, workspaceId), eq(aiKeys.provider, provider))).get()!;
  return { ok: true, value: toInfo(row) };
}
