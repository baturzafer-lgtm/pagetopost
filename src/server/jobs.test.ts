import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { openDb } from "@/db";

let db: ReturnType<typeof openDb>;
vi.mock("@/db", async (orig) => {
  const mod = await orig<typeof import("@/db")>();
  return { ...mod, getDb: () => db };
});

import { saveKey } from "./ai-keys";
import type { AiProviderAdapter } from "./ai";
import { getBudget, recordUsage, setBudgetCaps } from "./budget";
import { listJobOptions, listJobs, readAsset, recoverStaleJobs, runJob, startJob, STALE_AFTER_MS } from "./jobs";
import { localStorageDriver, setStorageForTests } from "./storage";
import { registerUser } from "./users";
import { createWorkspace } from "./workspaces";
import { sandboxAdapter } from "./ai/sandbox";

const tmp = mkdtemp(path.join(os.tmpdir(), "ptp-jobs-"));
afterAll(async () => rm(await tmp, { recursive: true, force: true }));

let actor: { userId: string; role: "owner"; workspaceId: string };
beforeEach(async () => {
  db = openDb(":memory:");
  setStorageForTests(localStorageDriver(await tmp));
  const u = await registerUser({ email: "a@x.de", name: "A", password: "geheim123" });
  const ws = createWorkspace(u.id, "Café");
  if (!ws.ok) throw new Error();
  actor = { userId: u.id, role: "owner", workspaceId: ws.value.id };
});

const sandbox = sandboxAdapter(0);
const start = (kind = "image", provider = "sandbox", extra: object = {}) => startJob(actor, { suggestionId: null, provider, kind, prompt: "Latte Art", ...extra }, sandbox);

describe("Jobs", () => {
  it("startet queued, reserviert Kosten, läuft zu done und bucht Verbrauch + Assets", async () => {
    const r = start("video");
    if (!r.ok) throw new Error(r.error);
    expect(r.value.job.status).toBe("queued");
    expect(getBudget(actor.workspaceId, "generation")).toMatchObject({ reservedCents: 25, spentCents: 0 });
    await runJob(r.value.job.id, sandbox);
    const [job] = listJobs(actor.workspaceId);
    expect(job).toMatchObject({ status: "done", costCents: 25 });
    expect(job.assets.map((a) => a.kind).sort()).toEqual(["audio", "video"]);
    expect(getBudget(actor.workspaceId, "generation")).toMatchObject({ reservedCents: 0, spentCents: 25 });
    const file = await readAsset(actor.workspaceId, job.assets[0].id);
    expect(file?.data.length).toBeGreaterThan(0);
    expect(await readAsset("fremder-ws", job.assets[0].id)).toBeNull();
  });

  it("Fehler des Providers: failed mit Meldung, keine Kosten, Reservierung frei", async () => {
    const broken: AiProviderAdapter = { ...sandbox, generateImage: async () => { throw new Error("Anbieter-Fehler (HTTP 500)"); } };
    const r = startJob(actor, { suggestionId: null, provider: "sandbox", kind: "image", prompt: "x" }, broken);
    if (!r.ok) throw new Error();
    await runJob(r.value.job.id, broken);
    expect(listJobs(actor.workspaceId)[0]).toMatchObject({ status: "failed", errorMessage: "Anbieter-Fehler (HTTP 500)", costCents: 0 });
    expect(getBudget(actor.workspaceId, "generation")).toMatchObject({ reservedCents: 0, spentCents: 0 });
  });

  it("führt einen Job nicht doppelt aus", async () => {
    const gen = vi.fn(sandbox.generateImage!);
    const a = { ...sandbox, generateImage: gen };
    const r = startJob(actor, { suggestionId: null, provider: "sandbox", kind: "image", prompt: "x" }, a);
    if (!r.ok) throw new Error();
    await Promise.all([runJob(r.value.job.id, a), runJob(r.value.job.id, a)]);
    expect(gen).toHaveBeenCalledTimes(1);
    expect(getBudget(actor.workspaceId, "generation").spentCents).toBe(3);
  });

  it("Hard-Cap: Start wird blockiert, parallele Reservierungen zählen mit", () => {
    setBudgetCaps("owner", actor.workspaceId, "generation", 30, 40);
    expect(start("video").ok).toBe(true);
    const second = start("video");
    expect(second.ok).toBe(false);
    expect(!second.ok && second.error).toMatch(/Stopp-Limit/);
    expect(start("image").ok).toBe(true);
  });

  it("Hard-Cap durch bereits gebuchten Verbrauch; Soft-Cap-Warnung", () => {
    setBudgetCaps("owner", actor.workspaceId, "generation", 20, 100);
    recordUsage(db, { workspaceId: actor.workspaceId, scope: "generation", costCents: 90, note: "x" });
    const warn = start("image");
    expect(warn.ok && warn.value.softCapWarning).toBe(true);
    recordUsage(db, { workspaceId: actor.workspaceId, scope: "generation", costCents: 10, note: "x" });
    const blocked = start("image");
    expect(!blocked.ok && blocked.error).toMatch(/aufgebraucht/);
  });

  it("prüft Rechte, Key-Pflicht, Medienart und fremde Vorschläge", () => {
    expect(startJob({ ...actor, role: "viewer" as never }, { suggestionId: null, provider: "sandbox", kind: "image", prompt: "x" }, sandbox).ok).toBe(false);
    expect(start("image", "openai").ok).toBe(false);
    expect(start("audio").ok).toBe(false);
    expect(start("image", "unbekannt").ok).toBe(false);
    expect(start("image", "sandbox", { prompt: "  " }).ok).toBe(false);
    expect(start("image", "sandbox", { suggestionId: "gibt-es-nicht" }).ok).toBe(false);
  });

  it("verwaiste Jobs werden als failed markiert", () => {
    const r = start("image");
    if (!r.ok) throw new Error();
    expect(recoverStaleJobs(actor.workspaceId)).toBe(0);
    expect(recoverStaleJobs(actor.workspaceId, new Date(Date.now() + STALE_AFTER_MS + 1000))).toBe(1);
    expect(listJobs(actor.workspaceId)[0].status).toBe("failed");
    expect(getBudget(actor.workspaceId, "generation").reservedCents).toBe(0);
  });

  it("Optionen: Sandbox immer, echte Anbieter nur mit Key; Budget-Sperre sichtbar", () => {
    expect(listJobOptions(actor.workspaceId).map((o) => o.provider)).toEqual(["sandbox"]);
    saveKey("owner", actor.workspaceId, "openai", "sk-proj-abcdefghijklmnop");
    const opts = listJobOptions(actor.workspaceId);
    expect(opts.map((o) => o.provider)).toEqual(["sandbox", "openai"]);
    expect(opts[1].kinds.video?.cents).toBe(40);
    setBudgetCaps("owner", actor.workspaceId, "generation", 10, 30);
    expect(listJobOptions(actor.workspaceId)[1].kinds.video?.blocked).toMatch(/Stopp-Limit/);
    expect(listJobOptions(actor.workspaceId)[1].kinds.image?.blocked).toBeNull();
  });
});

