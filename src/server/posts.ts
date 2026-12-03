import { and, asc, desc, eq, inArray, isNotNull, lte, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Post, PostStatus, Role, SocialPlatform } from "@/lib/types";
import { ensureAccess, hasFullAccess } from "./billing/subscription";
import { readAsset } from "./jobs";
import { canEditContent, canEditWorkspace } from "./permissions";
import { publicMediaUrl } from "./public-media";
import { loadPublishTarget } from "./social";
import { checkPostFit } from "./social/rules";
import { PLATFORM_LABEL } from "./social/rules";
import type { PublishMedia, SocialAdapter } from "./social/types";
import type { Result } from "./workspaces";

const { posts, postEvents, assets, contentSuggestions, socialAccounts } = schema;
const fail = (error: string) => ({ ok: false as const, error });
const NO_APPROVE = "Nur Inhaber:in und Admins können freigeben, planen und veröffentlichen.";

export const MAX_ATTEMPTS = 3;
/** Wartezeit vor dem jeweils nächsten automatischen Versuch. */
export const RETRY_DELAYS_MS = [5 * 60_000, 15 * 60_000];
export const STALE_POSTING_MS = 10 * 60_000;

type Actor = { userId: string; role: Role; workspaceId: string };
type Row = typeof posts.$inferSelect;
const toPost = (r: Row): Post => ({
  id: r.id, workspaceId: r.workspaceId, suggestionId: r.suggestionId, platform: r.platform, caption: r.caption,
  mediaAssetId: r.mediaAssetId, mediaKind: "text", status: r.status, scheduledAt: r.scheduledAt, postedAt: r.postedAt,
  externalId: r.externalId, externalUrl: r.externalUrl, sandbox: r.sandbox, errorMessage: r.errorMessage,
  attempts: r.attempts, retryAt: r.retryAt, createdBy: r.createdBy, approvedBy: r.approvedBy, createdAt: r.createdAt,
});

function mediaInfo(workspaceId: string, assetId: string | null) {
  if (!assetId) return null;
  const a = getDb().select().from(assets).where(and(eq(assets.id, assetId), eq(assets.workspaceId, workspaceId))).get();
  return a && a.kind !== "audio" ? { kind: a.kind, mime: a.mime } : null;
}

function logEvent(postId: string, kind: string, message: string, now = new Date()) {
  getDb().insert(postEvents).values({ id: crypto.randomUUID(), postId, at: now.toISOString(), kind, message }).run();
}

function load(workspaceId: string, id: string): Row | undefined {
  return getDb().select().from(posts).where(and(eq(posts.id, id), eq(posts.workspaceId, workspaceId))).get();
}

function patch(id: string, set: Partial<typeof posts.$inferInsert>, now = new Date()) {
  getDb().update(posts).set({ ...set, updatedAt: now.toISOString() }).where(eq(posts.id, id)).run();
}

/** Passen Text und Medium zur Plattform und zum verbundenen Kanal (Mock oder echt)? */
function validate(row: Pick<Row, "workspaceId" | "platform" | "caption" | "mediaAssetId">, requireAccount: boolean): string | null {
  const account = getDb().select().from(socialAccounts).where(and(eq(socialAccounts.workspaceId, row.workspaceId), eq(socialAccounts.platform, row.platform))).get();
  if (requireAccount) {
    if (!account) return `${PLATFORM_LABEL[row.platform]} ist nicht verbunden. Bitte zuerst unter „Kanäle verbinden“ verbinden.`;
    if (account.status === "expired") return `Die Verbindung zu ${PLATFORM_LABEL[row.platform]} ist abgelaufen. Bitte neu verbinden.`;
  }
  const media = mediaInfo(row.workspaceId, row.mediaAssetId);
  if (row.mediaAssetId && !media) return "Das gewählte Medium ist nicht (mehr) verfügbar.";
  return checkPostFit(row.platform, row.caption, media, account ? account.mode === "sandbox" : true);
}

export interface CreatePostInput {
  platform: SocialPlatform;
  caption: string;
  suggestionId?: string | null;
  mediaAssetId?: string | null;
}

export function createPost(actor: Actor, input: CreatePostInput, now = new Date()): Result<Post> {
  if (!canEditContent(actor.role)) return fail("Du hast keine Berechtigung, Beiträge anzulegen.");
  const access = ensureAccess(actor.workspaceId, now);
  if (!access.ok) return access;
  const db = getDb();
  const caption = input.caption.trim();
  if (input.suggestionId) {
    const s = db.select({ id: contentSuggestions.id }).from(contentSuggestions).where(and(eq(contentSuggestions.id, input.suggestionId), eq(contentSuggestions.workspaceId, actor.workspaceId))).get();
    if (!s) return fail("Vorschlag nicht gefunden.");
  }
  const row = { workspaceId: actor.workspaceId, platform: input.platform, caption, mediaAssetId: input.mediaAssetId || null };
  const problem = validate(row, false);
  if (problem) return fail(problem);
  const id = crypto.randomUUID();
  db.insert(posts).values({
    id, ...row, suggestionId: input.suggestionId || null, status: "draft", createdBy: actor.userId,
    createdAt: now.toISOString(), updatedAt: now.toISOString(),
  }).run();
  logEvent(id, "created", "Entwurf angelegt", now);
  return { ok: true, value: { ...toPost(load(actor.workspaceId, id)!) } };
}

export function updateCaption(actor: Actor, id: string, caption: string): Result {
  if (!canEditContent(actor.role)) return fail("Du hast keine Berechtigung, Beiträge zu bearbeiten.");
  const row = load(actor.workspaceId, id);
  if (!row) return fail("Beitrag nicht gefunden.");
  if (row.status !== "draft") return fail("Nur Entwürfe können bearbeitet werden. Setze den Beitrag zuerst zurück.");
  const next = { ...row, caption: caption.trim() };
  const problem = validate(next, false);
  if (problem) return fail(problem);
  patch(id, { caption: next.caption });
  return { ok: true };
}

export function submitForReview(actor: Actor, id: string): Result {
  if (!canEditContent(actor.role)) return fail("Du hast keine Berechtigung.");
  const row = load(actor.workspaceId, id);
  if (!row) return fail("Beitrag nicht gefunden.");
  if (row.status !== "draft") return fail("Nur Entwürfe können zur Freigabe gesendet werden.");
  const problem = validate(row, false);
  if (problem) return fail(problem);
  patch(id, { status: "in_review" });
  logEvent(id, "submitted", "Zur Freigabe gesendet");
  return { ok: true };
}

const PRE_APPROVAL: PostStatus[] = ["draft", "in_review"];

function approveRow(actor: Actor, row: Row): string | null {
  const problem = validate(row, true);
  if (problem) return problem;
  patch(row.id, { status: "approved", approvedBy: actor.userId, errorMessage: null });
  logEvent(row.id, "approved", "Freigegeben");
  return null;
}

export function approvePost(actor: Actor, id: string): Result {
  if (!canEditWorkspace(actor.role)) return fail(NO_APPROVE);
  const access = ensureAccess(actor.workspaceId);
  if (!access.ok) return access;
  const row = load(actor.workspaceId, id);
  if (!row) return fail("Beitrag nicht gefunden.");
  if (!PRE_APPROVAL.includes(row.status)) return fail("Dieser Beitrag wartet nicht auf Freigabe.");
  const problem = approveRow(actor, row);
  return problem ? fail(problem) : { ok: true };
}

/** Zurück in den Entwurf (Ablehnen bzw. Freigabe/Planung zurücknehmen). */
export function rejectPost(actor: Actor, id: string): Result {
  if (!canEditWorkspace(actor.role)) return fail(NO_APPROVE);
  const row = load(actor.workspaceId, id);
  if (!row) return fail("Beitrag nicht gefunden.");
  if (!["in_review", "approved", "scheduled"].includes(row.status)) return fail("Dieser Beitrag kann nicht zurückgesetzt werden.");
  patch(id, { status: "draft", approvedBy: null, scheduledAt: null });
  logEvent(id, "rejected", "Zurück in den Entwurf gesetzt");
  return { ok: true };
}

/** Plant einen Beitrag. Freigabe erfolgt implizit, wenn sie noch fehlt (der Planende ist Admin/Owner). */
export function schedulePost(actor: Actor, id: string, when: Date, now = new Date()): Result {
  if (!canEditWorkspace(actor.role)) return fail(NO_APPROVE);
  const access = ensureAccess(actor.workspaceId, now);
  if (!access.ok) return access;
  const row = load(actor.workspaceId, id);
  if (!row) return fail("Beitrag nicht gefunden.");
  if (!["draft", "in_review", "approved", "scheduled"].includes(row.status)) return fail("Dieser Beitrag kann nicht geplant werden.");
  if (Number.isNaN(when.getTime()) || when.getTime() <= now.getTime()) return fail("Der Zeitpunkt muss in der Zukunft liegen.");
  const problem = validate(row, true);
  if (problem) return fail(problem);
  patch(id, { status: "scheduled", scheduledAt: when.toISOString(), approvedBy: row.approvedBy ?? actor.userId, errorMessage: null, retryAt: null }, now);
  logEvent(id, "scheduled", `Geplant für ${when.toISOString()}`, now);
  return { ok: true };
}

export function unschedulePost(actor: Actor, id: string): Result {
  if (!canEditWorkspace(actor.role)) return fail(NO_APPROVE);
  const row = load(actor.workspaceId, id);
  if (!row) return fail("Beitrag nicht gefunden.");
  if (row.status !== "scheduled") return fail("Der Beitrag ist nicht geplant.");
  patch(id, { status: "approved", scheduledAt: null });
  logEvent(id, "unscheduled", "Planung aufgehoben");
  return { ok: true };
}

/**
 * Markiert den Beitrag atomar als „wird gesendet“. Gibt false zurück, wenn ein anderer Lauf ihn schon übernommen hat.
 * `from` begrenzt, aus welchen Zuständen übernommen werden darf.
 */
function claim(id: string, from: PostStatus[], now: Date, resetAttempts = false): boolean {
  const res = getDb().update(posts)
    .set({ status: "posting", updatedAt: now.toISOString(), retryAt: null, ...(resetAttempts ? { attempts: 0 } : {}) })
    .where(and(eq(posts.id, id), inArray(posts.status, from)))
    .run();
  if (res.changes === 0) return false;
  const row = getDb().select({ attempts: posts.attempts }).from(posts).where(eq(posts.id, id)).get()!;
  getDb().update(posts).set({ attempts: row.attempts + 1 }).where(eq(posts.id, id)).run();
  return true;
}

/** Sofort veröffentlichen: übernimmt den Beitrag; der eigentliche Versand läuft danach in `runPost`. */
export function publishNow(actor: Actor, id: string, now = new Date()): Result {
  if (!canEditWorkspace(actor.role)) return fail(NO_APPROVE);
  const access = ensureAccess(actor.workspaceId, now);
  if (!access.ok) return access;
  const row = load(actor.workspaceId, id);
  if (!row) return fail("Beitrag nicht gefunden.");
  if (!["draft", "in_review", "approved", "scheduled"].includes(row.status)) return fail("Dieser Beitrag kann nicht veröffentlicht werden.");
  const problem = validate(row, true);
  if (problem) return fail(problem);
  if (PRE_APPROVAL.includes(row.status)) patch(id, { approvedBy: actor.userId });
  if (!claim(id, ["draft", "in_review", "approved", "scheduled"], now, true)) return fail("Der Beitrag wird bereits gesendet.");
  logEvent(id, "posting", "Wird veröffentlicht", now);
  return { ok: true };
}

/** Manueller neuer Versuch eines fehlgeschlagenen Beitrags. */
export function retryPost(actor: Actor, id: string, now = new Date()): Result {
  if (!canEditWorkspace(actor.role)) return fail(NO_APPROVE);
  const access = ensureAccess(actor.workspaceId, now);
  if (!access.ok) return access;
  const row = load(actor.workspaceId, id);
  if (!row) return fail("Beitrag nicht gefunden.");
  if (row.status !== "failed") return fail("Nur fehlgeschlagene Beiträge können erneut versucht werden.");
  if (!claim(id, ["failed"], now, true)) return fail("Der Beitrag wird bereits gesendet.");
  logEvent(id, "retry", "Erneuter Versuch gestartet", now);
  return { ok: true };
}

export interface RunOptions {
  adapter?: SocialAdapter;
  now?: () => Date;
}

/** Sendet einen übernommenen Beitrag (Status „posting“) an die Plattform und hält das Ergebnis fest. */
export async function runPost(postId: string, opts: RunOptions = {}): Promise<void> {
  const now = opts.now ?? (() => new Date());
  const row = getDb().select().from(posts).where(eq(posts.id, postId)).get();
  if (!row || row.status !== "posting") return;

  const failWith = (message: string, retryable: boolean) => {
    const again = retryable && row.attempts < MAX_ATTEMPTS;
    const retryAt = again ? new Date(now().getTime() + (RETRY_DELAYS_MS[row.attempts - 1] ?? RETRY_DELAYS_MS.at(-1)!)).toISOString() : null;
    patch(postId, { status: "failed", errorMessage: message.slice(0, 300), retryAt }, now());
    logEvent(postId, "failed", again ? `Fehlgeschlagen (Versuch ${row.attempts}/${MAX_ATTEMPTS}): ${message.slice(0, 200)}. Neuer Versuch automatisch.` : `Fehlgeschlagen: ${message.slice(0, 200)}`, now());
  };

  const target = await loadPublishTarget(row.workspaceId, row.platform, opts.adapter);
  if (!target.ok) return failWith(target.error, false);
  const problem = validate(row, true);
  if (problem) return failWith(problem, false);

  let media: PublishMedia | null = null;
  if (row.mediaAssetId) {
    const info = mediaInfo(row.workspaceId, row.mediaAssetId)!;
    const file = await readAsset(row.workspaceId, row.mediaAssetId);
    if (!file) return failWith("Das Medium konnte nicht geladen werden.", false);
    media = { kind: info.kind as "image" | "video", mime: file.mime, data: file.data, publicUrl: publicMediaUrl(row.workspaceId, row.mediaAssetId) };
  }
  try {
    const res = await target.value.adapter.publish(target.value.ref, { caption: row.caption, media });
    patch(postId, { status: "posted", postedAt: now().toISOString(), externalId: res.externalId, externalUrl: res.url, sandbox: target.value.sandbox, errorMessage: null, retryAt: null }, now());
    logEvent(postId, "posted", target.value.sandbox ? "Mock-Veröffentlichung (nichts wurde gesendet)" : "Veröffentlicht", now());
  } catch (e) {
    failWith(e instanceof Error && e.message ? e.message : "Unbekannter Fehler beim Veröffentlichen.", true);
  }
}

/** Löscht Entwürfe/offene Beiträge, entfernt veröffentlichte Beiträge bei der Plattform (wo die API es erlaubt). */
export async function removePost(actor: Actor, id: string, opts: RunOptions = {}): Promise<Result<{ deleted: boolean }>> {
  const row = load(actor.workspaceId, id);
  if (!row) return fail("Beitrag nicht gefunden.");
  const unpublished: PostStatus[] = ["draft", "in_review", "approved", "scheduled", "failed", "removed"];
  if (unpublished.includes(row.status)) {
    const lightweight = row.status === "draft" || row.status === "in_review";
    if (!(lightweight ? canEditContent(actor.role) : canEditWorkspace(actor.role))) return fail(NO_APPROVE);
    getDb().delete(posts).where(eq(posts.id, id)).run();
    return { ok: true, value: { deleted: true } };
  }
  if (!canEditWorkspace(actor.role)) return fail(NO_APPROVE);
  if (row.status === "posting") return fail("Der Beitrag wird gerade gesendet.");
  if (row.status !== "posted" || !row.externalId) return fail("Dieser Beitrag kann nicht entfernt werden.");
  const target = await loadPublishTarget(row.workspaceId, row.platform, opts.adapter);
  if (!target.ok) return fail(target.error);
  const { adapter, ref, sandbox } = target.value;
  if (!sandbox && (!adapter.capabilities.delete || !adapter.remove)) {
    return fail(`${PLATFORM_LABEL[row.platform]} erlaubt das Löschen über die API nicht. Bitte den Beitrag direkt in der App löschen.`);
  }
  try {
    await adapter.remove?.(ref, row.externalId);
  } catch (e) {
    return fail(`Löschen fehlgeschlagen: ${e instanceof Error ? e.message.slice(0, 200) : "unbekannter Fehler"}`);
  }
  patch(id, { status: "removed" });
  logEvent(id, "removed", sandbox ? "Mock-Beitrag entfernt" : "Bei der Plattform gelöscht");
  return { ok: true, value: { deleted: false } };
}

export function listPosts(workspaceId: string, limit = 100): Post[] {
  const rows = getDb().select().from(posts).where(eq(posts.workspaceId, workspaceId)).orderBy(desc(posts.createdAt)).limit(limit).all();
  const assetIds = rows.map((r) => r.mediaAssetId).filter((v): v is string => !!v);
  const kinds = new Map<string, "image" | "video">();
  if (assetIds.length) for (const a of getDb().select().from(assets).where(inArray(assets.id, assetIds)).all()) if (a.kind !== "audio") kinds.set(a.id, a.kind);
  return rows.map((r) => ({ ...toPost(r), mediaKind: r.mediaAssetId ? (kinds.get(r.mediaAssetId) ?? "text") : "text" }));
}

export function listPostEvents(workspaceId: string, postId: string): { at: string; kind: string; message: string }[] {
  if (!load(workspaceId, postId)) return [];
  return getDb().select().from(postEvents).where(eq(postEvents.postId, postId)).orderBy(asc(postEvents.at)).all().map((e) => ({ at: e.at, kind: e.kind, message: e.message }));
}

export interface PostableAsset { id: string; kind: "image" | "video"; mime: string; prompt: string; sandbox: boolean; createdAt: string }

export function listPostableAssets(workspaceId: string, limit = 50): PostableAsset[] {
  const rows = getDb()
    .select({ id: assets.id, kind: assets.kind, mime: assets.mime, createdAt: assets.createdAt, prompt: schema.generationJobs.prompt, provider: schema.generationJobs.provider })
    .from(assets)
    .innerJoin(schema.generationJobs, eq(assets.jobId, schema.generationJobs.id))
    .where(and(eq(assets.workspaceId, workspaceId), inArray(assets.kind, ["image", "video"])))
    .orderBy(desc(assets.createdAt))
    .limit(limit)
    .all();
  return rows.map((r) => ({ id: r.id, kind: r.kind as "image" | "video", mime: r.mime, prompt: r.prompt, sandbox: r.provider === "sandbox" || r.provider === "premium", createdAt: r.createdAt }));
}

/**
 * Scheduler-Takt: fällige geplante Beiträge, Wiederholungen fehlgeschlagener Beiträge und verwaiste „posting“-Beiträge.
 * Gibt die Zahl der verarbeiteten Beiträge zurück.
 */
export async function runDuePosts(opts: RunOptions & { guard?: (workspaceId: string, now: Date) => boolean } = {}): Promise<number> {
  const clock = opts.now ?? (() => new Date());
  const db = getDb();
  const nowIso = clock().toISOString();

  const stale = db.select().from(posts).where(and(eq(posts.status, "posting"), lte(posts.updatedAt, new Date(clock().getTime() - STALE_POSTING_MS).toISOString()))).all();
  for (const p of stale) {
    patch(p.id, { status: "failed", errorMessage: "Unterbrochen (Neustart oder Zeitüberschreitung). Der Status auf der Plattform ist unbekannt; bitte prüfen.", retryAt: null }, clock());
    logEvent(p.id, "failed", "Versand unterbrochen; kein automatischer Neuversuch, um Doppelposts zu vermeiden", clock());
  }

  const due = db.select().from(posts)
    .where(or(
      and(eq(posts.status, "scheduled"), lte(posts.scheduledAt, nowIso)),
      and(eq(posts.status, "failed"), isNotNull(posts.retryAt), lte(posts.retryAt, nowIso)),
    ))
    .orderBy(asc(posts.scheduledAt))
    .all();

  let count = 0;
  for (const p of due) {
    if (!(opts.guard ?? hasFullAccess)(p.workspaceId, clock())) {
      if (p.status === "scheduled") {
        patch(p.id, { status: "failed", errorMessage: "Kein aktives Abo. Der geplante Beitrag wurde nicht gesendet.", retryAt: null }, clock());
        logEvent(p.id, "failed", "Nicht gesendet: kein aktives Abo", clock());
      } else patch(p.id, { retryAt: null }, clock());
      continue;
    }
    if (!claim(p.id, [p.status], clock())) continue;
    logEvent(p.id, "posting", p.status === "failed" ? "Automatischer neuer Versuch" : "Geplante Veröffentlichung gestartet", clock());
    await runPost(p.id, opts);
    count++;
  }
  return count;
}
