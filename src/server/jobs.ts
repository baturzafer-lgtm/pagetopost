import { and, desc, eq, inArray, lt } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Asset, ContentSuggestion, GenerationJob, OwnGenerationProviderId, Role } from "@/lib/types";
import { getAdapter, isAiProviderId, type AiProviderAdapter } from "./ai";
import { getPlainKey } from "./ai-keys";
import { getBudget, recordUsage } from "./budget";
import { ensureAccess } from "./billing/subscription";
import { checkSpend, describeDenied, type SpendDecision } from "./budget-logic";
import { canEditContent } from "./permissions";
import { generatePremiumMock } from "./premium/provider";
import { getStorage } from "./storage";
import type { Result } from "./workspaces";

const { generationJobs, assets, contentSuggestions } = schema;
const fail = (error: string) => ({ ok: false as const, error });

/** Jobs, die länger als Adapter-Timeout + Puffer laufen, gelten nach Neustart/Absturz als verwaist. */
export const STALE_AFTER_MS = 12 * 60_000;
const MAX_PROMPT = 900;
const EXT: Record<string, string> = { "image/png": "png", "image/webp": "webp", "image/jpeg": "jpg", "image/svg+xml": "svg", "video/mp4": "mp4", "video/webm": "webm", "audio/wav": "wav" };

type JobRow = typeof generationJobs.$inferSelect;
const toJob = (r: JobRow): GenerationJob => ({
  id: r.id,
  workspaceId: r.workspaceId,
  suggestionId: r.suggestionId,
  createdBy: r.createdBy,
  provider: r.provider,
  kind: r.kind,
  prompt: r.prompt,
  status: r.status,
  estimatedCents: r.estimatedCents,
  costCents: r.costCents,
  errorMessage: r.errorMessage,
  createdAt: r.createdAt,
  startedAt: r.startedAt,
  finishedAt: r.finishedAt,
});

export const promptFromSuggestion = (s: Pick<ContentSuggestion, "title" | "body">) => `${s.title}. ${s.body}`.replace(/\s+/g, " ").trim().slice(0, MAX_PROMPT);

export interface JobOption {
  provider: OwnGenerationProviderId;
  label: string;
  kinds: Partial<Record<"image" | "video", { cents: number; blocked: string | null; warning: boolean }>>;
}

/** Verfügbare Anbieter (Sandbox immer, echte nur mit hinterlegtem Key) inkl. Kostenschätzung und Budget-Prüfung vor dem Start. */
export function listJobOptions(workspaceId: string, now = new Date()): JobOption[] {
  const budget = getBudget(workspaceId, "generation", now);
  const ids: OwnGenerationProviderId[] = ["sandbox", "openai", "gemini", "replicate"];
  const options: JobOption[] = [];
  for (const id of ids) {
    if (id !== "sandbox" && !getPlainKey(workspaceId, id)) continue;
    const adapter = getAdapter(id);
    const kinds: JobOption["kinds"] = {};
    for (const kind of ["image", "video"] as const) {
      if (kind === "image" ? !adapter.generateImage : !adapter.generateVideo) continue;
      const cents = adapter.estimateCents(kind);
      const d = checkSpend(budget, cents);
      kinds[kind] = { cents, blocked: d.allowed ? null : describeDenied(d.reason), warning: d.allowed && d.levelAfter === "soft" };
    }
    options.push({ provider: id, label: adapter.label, kinds });
  }
  return options;
}

export interface StartJobInput {
  suggestionId: string | null;
  provider: string;
  kind: string;
  prompt?: string;
}

export interface StartJobResult {
  job: GenerationJob;
  softCapWarning: boolean;
}

/** Legt einen Job an (Status queued) und reserviert die geschätzten Kosten atomar gegen das Budget. */
export function startJob(
  actor: { userId: string; role: Role; workspaceId: string },
  input: StartJobInput,
  adapter: AiProviderAdapter | null = null,
  now = new Date(),
): Result<StartJobResult> {
  if (!canEditContent(actor.role)) return fail("Dafür fehlen dir die Rechte.");
  const access = ensureAccess(actor.workspaceId, now);
  if (!access.ok) return access;
  const provider = input.provider;
  if (provider !== "sandbox" && !isAiProviderId(provider)) return fail("Unbekannter Anbieter.");
  if (input.kind !== "image" && input.kind !== "video") return fail("Bitte wähle Bild oder Video.");
  const kind: "image" | "video" = input.kind;
  const providerId = provider as OwnGenerationProviderId;
  const ad = adapter ?? getAdapter(providerId);
  if (kind === "image" ? !ad.generateImage : !ad.generateVideo) return fail("Dieser Anbieter unterstützt diese Medienart nicht.");
  if (providerId !== "sandbox" && !getPlainKey(actor.workspaceId, providerId)) return fail("Für diesen Anbieter ist kein KI-Key hinterlegt.");

  const db = getDb();
  let prompt = (input.prompt ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_PROMPT);
  if (input.suggestionId) {
    const s = db.select().from(contentSuggestions).where(and(eq(contentSuggestions.id, input.suggestionId), eq(contentSuggestions.workspaceId, actor.workspaceId))).get();
    if (!s) return fail("Vorschlag nicht gefunden.");
    prompt ||= promptFromSuggestion(s);
  }
  if (!prompt) return fail("Bitte gib eine Beschreibung an.");

  const estimate = ad.estimateCents(kind);
  return db.transaction((tx) => {
    const decision: SpendDecision = checkSpend(getBudget(actor.workspaceId, "generation", now, tx), estimate);
    if (!decision.allowed) return fail(describeDenied(decision.reason));
    const row = {
      id: crypto.randomUUID(),
      workspaceId: actor.workspaceId,
      suggestionId: input.suggestionId,
      createdBy: actor.userId,
      provider: providerId,
      kind,
      prompt,
      status: "queued" as const,
      estimatedCents: estimate,
      costCents: 0,
      errorMessage: null,
      createdAt: now.toISOString(),
      startedAt: null,
      finishedAt: null,
    };
    tx.insert(generationJobs).values(row).run();
    return { ok: true as const, value: { job: toJob(row), softCapWarning: decision.levelAfter === "soft" } };
  });
}

/** Führt einen queued-Job aus. Fehler werden am Job gespeichert; es wird nie geworfen. */
export async function runJob(jobId: string, adapterOverride?: AiProviderAdapter): Promise<void> {
  const db = getDb();
  const claimed = db
    .update(generationJobs)
    .set({ status: "running", startedAt: new Date().toISOString() })
    .where(and(eq(generationJobs.id, jobId), eq(generationJobs.status, "queued")))
    .returning()
    .get();
  if (!claimed) return;

  const finishFailed = (message: string): void => {
    db.update(generationJobs).set({ status: "failed", errorMessage: message, finishedAt: new Date().toISOString() }).where(eq(generationJobs.id, jobId)).run();
  };

  try {
    let result;
    if (claimed.provider === "premium") {
      result = await generatePremiumMock(claimed.id, claimed.prompt);
    } else {
      const adapter = adapterOverride ?? getAdapter(claimed.provider);
      const key = claimed.provider === "sandbox" ? "" : getPlainKey(claimed.workspaceId, claimed.provider);
      if (key === null) return finishFailed("Der KI-Key ist nicht mehr verfügbar. Bitte unter „KI & Budgets“ neu hinterlegen.");
      result = claimed.kind === "image" ? await adapter.generateImage!(key, claimed.prompt) : await adapter.generateVideo!(key, claimed.prompt);
    }

    const storage = getStorage();
    const stored: { id: string; kind: Asset["kind"]; mime: string; storageKey: string; bytes: number }[] = [];
    for (const f of result.files) {
      const id = crypto.randomUUID();
      const storageKey = `${claimed.workspaceId}/${claimed.id}/${id}.${EXT[f.mime] ?? "bin"}`;
      await storage.put(storageKey, f.data);
      stored.push({ id, kind: f.kind, mime: f.mime, storageKey, bytes: f.data.length });
    }
    const now = new Date();
    db.transaction((tx) => {
      for (const s of stored) tx.insert(assets).values({ ...s, workspaceId: claimed.workspaceId, jobId: claimed.id, createdAt: now.toISOString() }).run();
      tx.update(generationJobs).set({ status: "done", costCents: result.costCents, finishedAt: now.toISOString() }).where(eq(generationJobs.id, jobId)).run();
      recordUsage(tx, { workspaceId: claimed.workspaceId, scope: claimed.provider === "premium" ? "premium" : "generation", costCents: result.costCents, jobId, note: `${claimed.provider} ${claimed.kind}` }, now);
    });
  } catch (e) {
    finishFailed(e instanceof Error && e.message ? e.message.slice(0, 300) : "Unbekannter Fehler bei der Erzeugung.");
  }
}

/** Setzt hängende Jobs (z. B. nach Server-Neustart) auf failed und gibt ihre Reservierung frei. */
export function recoverStaleJobs(workspaceId: string, now = new Date()): number {
  const cutoff = new Date(now.getTime() - STALE_AFTER_MS).toISOString();
  const res = getDb()
    .update(generationJobs)
    .set({ status: "failed", errorMessage: "Abgebrochen: Der Auftrag wurde nicht abgeschlossen (Neustart oder Zeitüberschreitung).", finishedAt: now.toISOString() })
    .where(
      and(
        eq(generationJobs.workspaceId, workspaceId),
        inArray(generationJobs.status, ["queued", "running"]),
        lt(generationJobs.createdAt, cutoff),
      ),
    )
    .run();
  return res.changes;
}

export interface JobWithAssets extends GenerationJob {
  assets: Asset[];
}

export function listJobs(workspaceId: string, opts: { suggestionId?: string; limit?: number } = {}): JobWithAssets[] {
  recoverStaleJobs(workspaceId);
  const db = getDb();
  const rows = db
    .select()
    .from(generationJobs)
    .where(opts.suggestionId ? and(eq(generationJobs.workspaceId, workspaceId), eq(generationJobs.suggestionId, opts.suggestionId)) : eq(generationJobs.workspaceId, workspaceId))
    .orderBy(desc(generationJobs.createdAt))
    .limit(opts.limit ?? 50)
    .all();
  if (rows.length === 0) return [];
  const files = db.select().from(assets).where(inArray(assets.jobId, rows.map((r) => r.id))).all();
  return rows.map((r) => ({
    ...toJob(r),
    assets: files
      .filter((f) => f.jobId === r.id)
      .map((f) => ({ id: f.id, workspaceId: f.workspaceId, jobId: f.jobId, kind: f.kind, mime: f.mime, bytes: f.bytes, createdAt: f.createdAt })),
  }));
}

/** Liefert Asset-Bytes nur für den Workspace, dem das Asset gehört. */
export async function readAsset(workspaceId: string, assetId: string): Promise<{ data: Buffer; mime: string } | null> {
  const row = getDb().select().from(assets).where(and(eq(assets.id, assetId), eq(assets.workspaceId, workspaceId))).get();
  if (!row) return null;
  try {
    return { data: await getStorage().get(row.storageKey), mime: row.mime };
  } catch {
    return null;
  }
}
