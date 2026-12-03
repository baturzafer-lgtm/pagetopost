import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { openDb, schema } from "@/db";

let db: ReturnType<typeof openDb>;
vi.mock("@/db", async (orig) => {
  const mod = await orig<typeof import("@/db")>();
  return { ...mod, getDb: () => db };
});

import { sandboxAdapter } from "./ai/sandbox";
import { runJob, startJob } from "./jobs";
import {
  approvePost, createPost, listPostableAssets, listPostEvents, listPosts, MAX_ATTEMPTS, publishNow, rejectPost, removePost, retryPost,
  runDuePosts, runPost, schedulePost, submitForReview, unschedulePost, updateCaption,
} from "./posts";
import { signMediaToken, verifyMediaToken } from "./public-media";
import { connectSandbox } from "./social";
import type { SocialAdapter } from "./social/types";
import { localStorageDriver, setStorageForTests } from "./storage";
import { registerUser } from "./users";
import { createWorkspace } from "./workspaces";

const tmp = mkdtemp(path.join(os.tmpdir(), "ptp-posts-"));
afterAll(async () => rm(await tmp, { recursive: true, force: true }));

type Actor = { userId: string; role: "owner" | "editor" | "viewer" | "admin"; workspaceId: string };
let owner: Actor;
let editor: Actor;
const minutes = (n: number) => new Date(Date.now() + n * 60_000);

beforeEach(async () => {
  db = openDb(":memory:");
  setStorageForTests(localStorageDriver(await tmp));
  const u = await registerUser({ email: "a@x.de", name: "A", password: "geheim123" });
  const ws = createWorkspace(u.id, "Café");
  if (!ws.ok) throw new Error();
  owner = { userId: u.id, role: "owner", workspaceId: ws.value.id };
  editor = { ...owner, userId: "editor-1", role: "editor" };
  connectSandbox("owner", owner.workspaceId, "facebook");
});

const ok = <T,>(r: { ok: boolean; value?: T; error?: string }): T => {
  if (!r.ok) throw new Error(r.error);
  return r.value as T;
};
const draft = (caption = "Frischer Kaffee", platform: "facebook" | "x" | "tiktok" = "facebook", mediaAssetId: string | null = null) => ok(createPost(editor, { platform, caption, mediaAssetId }));

async function makeAsset(kind: "image" | "video" = "image") {
  const sb = sandboxAdapter(0);
  const j = ok(startJob(owner, { suggestionId: null, provider: "sandbox", kind, prompt: "Latte" }, sb));
  await runJob(j.job.id, sb);
  return listPostableAssets(owner.workspaceId).find((a) => a.kind === kind)!;
}

const adapterWith = (publish: SocialAdapter["publish"], extra: Partial<SocialAdapter> = {}): SocialAdapter => ({
  platform: "facebook", label: "FB", capabilities: { image: true, video: true, textOnly: true, delete: true, maxCaption: 5000 },
  envVars: [], isConfigured: () => true, authUrl: () => "", connect: async () => { throw new Error("x"); }, publish, ...extra,
});

describe("Freigabe-Workflow", () => {
  it("Entwurf → Freigabe → freigegeben; Redakteur darf nicht freigeben", () => {
    const p = draft();
    expect(p.status).toBe("draft");
    expect(submitForReview(editor, p.id).ok).toBe(true);
    expect(approvePost(editor, p.id)).toMatchObject({ ok: false });
    expect(publishNow(editor, p.id)).toMatchObject({ ok: false });
    expect(schedulePost(editor, p.id, minutes(5))).toMatchObject({ ok: false });
    expect(approvePost(owner, p.id).ok).toBe(true);
    expect(listPosts(owner.workspaceId)[0]).toMatchObject({ status: "approved", approvedBy: owner.userId });
    expect(listPostEvents(owner.workspaceId, p.id).map((e) => e.kind)).toEqual(["created", "submitted", "approved"]);
  });
  it("Betrachter dürfen nichts anlegen; ablehnen setzt zurück", () => {
    expect(createPost({ ...owner, role: "viewer" }, { platform: "facebook", caption: "x" })).toMatchObject({ ok: false });
    const p = draft();
    submitForReview(editor, p.id);
    expect(rejectPost(owner, p.id).ok).toBe(true);
    expect(listPosts(owner.workspaceId)[0].status).toBe("draft");
    expect(updateCaption(editor, p.id, "Neu").ok).toBe(true);
    submitForReview(editor, p.id);
    expect(updateCaption(editor, p.id, "Zu spät")).toMatchObject({ ok: false });
  });
  it("Freigabe verlangt verbundenen Kanal; Plattformregeln werden geprüft", () => {
    const x = draft("Hallo X", "x");
    expect(approvePost(owner, x.id)).toMatchObject({ ok: false, error: expect.stringContaining("nicht verbunden") });
    expect(createPost(editor, { platform: "x", caption: "a".repeat(281) })).toMatchObject({ ok: false, error: expect.stringContaining("zu lang") });
    expect(createPost(editor, { platform: "tiktok", caption: "ohne Video" })).toMatchObject({ ok: false });
  });
  it("fremde Workspaces: Medium und Vorschlag müssen zum Workspace gehören", () => {
    expect(createPost(editor, { platform: "facebook", caption: "x", mediaAssetId: "fremd" })).toMatchObject({ ok: false });
    expect(createPost(editor, { platform: "facebook", caption: "x", suggestionId: "fremd" })).toMatchObject({ ok: false });
  });
  it("Mock-Medien dürfen nicht auf echte Kanäle", async () => {
    const asset = await makeAsset("image");
    const p = draft("Bild", "facebook", asset.id);
    expect(approvePost(owner, p.id).ok).toBe(true);
    db.update(schema.socialAccounts).set({ mode: "live" }).run();
    expect(publishNow(owner, p.id)).toMatchObject({ ok: false, error: expect.stringContaining("Sandbox") });
  });
});

describe("Veröffentlichen", () => {
  it("sofort: posting → posted über den Mock-Kanal (inkl. Medium)", async () => {
    const asset = await makeAsset("image");
    const p = draft("Mit Bild", "facebook", asset.id);
    ok(publishNow(owner, p.id));
    expect(listPosts(owner.workspaceId)[0].status).toBe("posting");
    expect(publishNow(owner, p.id)).toMatchObject({ ok: false });
    await runPost(p.id);
    expect(listPosts(owner.workspaceId)[0]).toMatchObject({ status: "posted", sandbox: true, mediaKind: "image", attempts: 1 });
    expect(listPostEvents(owner.workspaceId, p.id).at(-1)?.message).toContain("Mock");
  });
  it("übergibt Text und signierte Medien-URL an den Adapter", async () => {
    const asset = await makeAsset("image");
    const publish = vi.fn(async () => ({ externalId: "E1", url: "https://fb/E1" }));
    const p = draft("Mit Bild", "facebook", asset.id);
    ok(publishNow(owner, p.id));
    await runPost(p.id, { adapter: adapterWith(publish) });
    const input = (publish.mock.calls[0] as unknown as [unknown, { caption: string; media: { publicUrl: string; kind: string } }])[1];
    expect(input.caption).toBe("Mit Bild");
    expect(input.media.kind).toBe("image");
    const token = input.media.publicUrl.split("/").pop()!;
    expect(verifyMediaToken(token)).toEqual({ workspaceId: owner.workspaceId, assetId: asset.id });
    expect(listPosts(owner.workspaceId)[0]).toMatchObject({ externalId: "E1", externalUrl: "https://fb/E1" });
  });
  it("Medien-Token: manipuliert oder abgelaufen wird abgelehnt", () => {
    const t = signMediaToken("w", "a", 1000, 1000);
    expect(verifyMediaToken(t, 1500)).toEqual({ workspaceId: "w", assetId: "a" });
    expect(verifyMediaToken(t, 2500)).toBeNull();
    expect(verifyMediaToken(`${t}x`, 1500)).toBeNull();
    expect(verifyMediaToken(signMediaToken("w", "a", 1000, 1000).replace(/^./, "Z"), 1500)).toBeNull();
    expect(verifyMediaToken("kaputt")).toBeNull();
  });
});

describe("Planung und Scheduler", () => {
  it("plant in der Zukunft, hebt auf, führt nur Fälliges aus", async () => {
    const p = draft();
    expect(schedulePost(owner, p.id, minutes(-1))).toMatchObject({ ok: false });
    ok(schedulePost(owner, p.id, minutes(10)));
    expect(listPosts(owner.workspaceId)[0]).toMatchObject({ status: "scheduled", approvedBy: owner.userId });
    expect(await runDuePosts()).toBe(0);
    ok(unschedulePost(owner, p.id));
    expect(listPosts(owner.workspaceId)[0]).toMatchObject({ status: "approved", scheduledAt: null });
    ok(schedulePost(owner, p.id, minutes(10)));
    expect(await runDuePosts({ now: () => minutes(11) })).toBe(1);
    expect(listPosts(owner.workspaceId)[0].status).toBe("posted");
    expect(await runDuePosts({ now: () => minutes(12) })).toBe(0);
  });
  it("Doppelte Scheduler-Läufe senden nur einmal", async () => {
    const publish = vi.fn(async () => ({ externalId: "E", url: null }));
    const p = draft();
    ok(schedulePost(owner, p.id, minutes(1)));
    const now = () => minutes(2);
    const adapter = adapterWith(publish);
    await Promise.all([runDuePosts({ now, adapter }), runDuePosts({ now, adapter })]);
    expect(publish).toHaveBeenCalledTimes(1);
  });
  it("Guard (z. B. ohne Abo) verhindert den Versand geplanter Beiträge", async () => {
    const p = draft();
    ok(schedulePost(owner, p.id, minutes(1)));
    expect(await runDuePosts({ now: () => minutes(2), guard: () => false })).toBe(0);
    expect(listPosts(owner.workspaceId)[0]).toMatchObject({ status: "failed", errorMessage: expect.stringContaining("Abo") });
  });
});

describe("Fehler und Retry", () => {
  it("Backoff: bis zu 3 Versuche, dann endgültig fehlgeschlagen; Token landet nicht in der Meldung", async () => {
    const publish = vi.fn(async () => { throw new Error("Server down"); });
    const adapter = adapterWith(publish);
    const p = draft();
    ok(publishNow(owner, p.id));
    const t0 = Date.now();
    await runPost(p.id, { adapter });
    let post = listPosts(owner.workspaceId)[0];
    expect(post).toMatchObject({ status: "failed", attempts: 1, errorMessage: "Server down" });
    expect(new Date(post.retryAt!).getTime() - t0).toBeGreaterThanOrEqual(5 * 60_000 - 1000);
    expect(await runDuePosts({ now: () => new Date(t0 + 4 * 60_000), adapter })).toBe(0);
    expect(await runDuePosts({ now: () => new Date(t0 + 6 * 60_000), adapter })).toBe(1);
    post = listPosts(owner.workspaceId)[0];
    expect(post.attempts).toBe(2);
    expect(new Date(post.retryAt!).getTime() - (t0 + 6 * 60_000)).toBeGreaterThanOrEqual(15 * 60_000 - 1000);
    expect(await runDuePosts({ now: () => new Date(t0 + 30 * 60_000), adapter })).toBe(1);
    post = listPosts(owner.workspaceId)[0];
    expect(post).toMatchObject({ status: "failed", attempts: MAX_ATTEMPTS, retryAt: null });
    expect(await runDuePosts({ now: () => new Date(t0 + 90 * 60_000), adapter })).toBe(0);
    expect(publish).toHaveBeenCalledTimes(3);
  });
  it("manueller Retry setzt die Zählung zurück und kann gelingen", async () => {
    const publish = vi.fn().mockRejectedValueOnce(new Error("kurz weg")).mockResolvedValue({ externalId: "OK", url: null });
    const adapter = adapterWith(publish as unknown as SocialAdapter["publish"]);
    const p = draft();
    ok(publishNow(owner, p.id));
    await runPost(p.id, { adapter });
    expect(retryPost(editor, p.id)).toMatchObject({ ok: false });
    ok(retryPost(owner, p.id));
    await runPost(p.id, { adapter });
    expect(listPosts(owner.workspaceId)[0]).toMatchObject({ status: "posted", attempts: 1, externalId: "OK" });
  });
  it("Verbindungsfehler (nicht verbunden) wird nicht automatisch wiederholt", async () => {
    const p = draft();
    ok(publishNow(owner, p.id));
    db.delete(schema.socialAccounts).run();
    await runPost(p.id);
    expect(listPosts(owner.workspaceId)[0]).toMatchObject({ status: "failed", retryAt: null });
  });
  it("verwaiste „posting“-Beiträge werden als fehlgeschlagen markiert, nicht erneut gesendet", async () => {
    const publish = vi.fn();
    const p = draft();
    ok(publishNow(owner, p.id));
    await runDuePosts({ now: () => minutes(30), adapter: adapterWith(publish) });
    expect(listPosts(owner.workspaceId)[0]).toMatchObject({ status: "failed", retryAt: null });
    expect(publish).not.toHaveBeenCalled();
  });
});

describe("Löschen / Widerruf", () => {
  it("Entwürfe löschen Redakteure, Veröffentlichtes nur Admin/Owner", async () => {
    const p = draft();
    expect(await removePost(editor, p.id)).toMatchObject({ ok: true, value: { deleted: true } });
    const q = draft();
    ok(publishNow(owner, q.id));
    await runPost(q.id);
    expect(await removePost(editor, q.id)).toMatchObject({ ok: false });
  });
  it("entfernt bei der Plattform (Mock) und behält die Historie", async () => {
    const p = draft();
    ok(publishNow(owner, p.id));
    await runPost(p.id);
    expect(await removePost(owner, p.id)).toMatchObject({ ok: true, value: { deleted: false } });
    expect(listPosts(owner.workspaceId)[0].status).toBe("removed");
  });
  it("live: ruft die API auf, wenn erlaubt; sonst klare Meldung", async () => {
    const remove = vi.fn(async () => {});
    const ok1 = adapterWith(async () => ({ externalId: "E9", url: null }), { remove });
    const p = draft();
    ok(publishNow(owner, p.id));
    db.update(schema.socialAccounts).set({ mode: "live" }).run();
    await runPost(p.id, { adapter: ok1 });
    expect(await removePost(owner, p.id, { adapter: ok1 })).toMatchObject({ ok: true });
    expect(remove).toHaveBeenCalledWith(expect.anything(), "E9");

    const q = draft("zweiter");
    ok(publishNow(owner, q.id));
    const noDelete = adapterWith(async () => ({ externalId: "E10", url: null }), { capabilities: { image: true, video: true, textOnly: true, delete: false, maxCaption: 100 }, remove: undefined });
    await runPost(q.id, { adapter: noDelete });
    expect(await removePost(owner, q.id, { adapter: noDelete })).toMatchObject({ ok: false, error: expect.stringContaining("direkt in der App") });
  });
});
