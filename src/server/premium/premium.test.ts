import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openDb, schema } from "@/db";

let db: ReturnType<typeof openDb>;
vi.mock("@/db", async (orig) => {
  const mod = await orig<typeof import("@/db")>();
  return { ...mod, getDb: () => db };
});

import { getBudget, setBudgetCaps } from "../budget";
import { listJobs, runJob, startJob } from "../jobs";
import { localStorageDriver, setStorageForTests } from "../storage";
import { registerUser } from "../users";
import { createWorkspace } from "../workspaces";
import { getPremiumServices } from "./catalog";
import { orderTotal, ownFallbackNotice, premiumBudgetNotices, projectedPremiumNotices } from "./logic";
import { listPremiumJournal, quotePremium, startPremiumOrder, type StartPremiumInput } from "./orders";
import { listPostableAssets } from "../posts";

process.env.SANDBOX_DELAY_MS = "0";
const tmp = mkdtemp(path.join(os.tmpdir(), "ptp-premium-"));
afterAll(async () => rm(await tmp, { recursive: true, force: true }));

type Actor = { userId: string; role: "owner" | "admin" | "editor" | "viewer"; workspaceId: string };
let owner: Actor;
beforeEach(async () => {
  db = openDb(":memory:");
  setStorageForTests(localStorageDriver(await tmp));
  const u = await registerUser({ email: "a@x.de", name: "A", password: "geheim123" });
  const ws = createWorkspace(u.id, "Café");
  if (!ws.ok) throw new Error();
  owner = { userId: u.id, role: "owner", workspaceId: ws.value.id };
});
afterEach(() => {
  delete process.env.PREMIUM_PRICE_IMAGE_STANDARD_CENTS;
  delete process.env.PREMIUM_ENABLED;
});

const setLimit = (soft: number, hard: number) => {
  const r = setBudgetCaps("owner", owner.workspaceId, "premium", soft, hard);
  if (!r.ok) throw new Error(r.error);
};
const order = (over: Partial<StartPremiumInput> = {}, actor: Actor = owner) =>
  startPremiumOrder(actor, { serviceId: "image_standard", quantity: 2, suggestionId: null, prompt: "Latte Art", acknowledged: true, confirmedTotalCents: 300, ...over });
const counts = () => ({ jobs: db.select().from(schema.generationJobs).all().length, orders: db.select().from(schema.premiumOrders).all().length });

describe("Katalog und Preise", () => {
  it("Preise je Leistung, per Konfiguration änderbar; Modell ist als Mock gekennzeichnet", () => {
    const services = getPremiumServices();
    expect(services.map((s) => s.id)).toEqual(["image_standard", "image_hd", "video_short", "video_long"]);
    expect(services[0]).toMatchObject({ unitCents: 150, model: expect.stringContaining("Mock") });
    expect(services.find((s) => s.id === "video_short")?.scope).toContain("mit Ton");
    process.env.PREMIUM_PRICE_IMAGE_STANDARD_CENTS = "199";
    expect(getPremiumServices()[0].unitCents).toBe(199);
    process.env.PREMIUM_PRICE_IMAGE_STANDARD_CENTS = "kaputt";
    expect(getPremiumServices()[0].unitCents).toBe(150);
  });
  it("Premium ist deutlich teurer als die Eigen-Key-Sandbox-Schätzung (3 ¢ Bild)", () => {
    expect(getPremiumServices()[0].unitCents).toBeGreaterThan(3 * 10);
  });
  it("Quote: Summe aus Einzelpreis × Menge; ungültige Mengen werden abgelehnt", () => {
    setLimit(500, 1000);
    expect(quotePremium(owner.workspaceId, "image_standard", 3)).toMatchObject({ ok: true, value: { totalCents: 450, unitCents: 150, denied: null } });
    expect(quotePremium(owner.workspaceId, "image_standard", 5)).toMatchObject({ ok: false });
    expect(quotePremium(owner.workspaceId, "video_short", 2)).toMatchObject({ ok: false });
    expect(quotePremium(owner.workspaceId, "gibt-es-nicht", 1)).toMatchObject({ ok: false });
    expect(orderTotal(1200, 1)).toBe(1200);
  });
  it("Abschaltbar per Env", () => {
    process.env.PREMIUM_ENABLED = "false";
    expect(quotePremium(owner.workspaceId, "image_standard", 1)).toMatchObject({ ok: false });
  });
});

describe("Bestätigungspflicht", () => {
  beforeEach(() => setLimit(2000, 3000));

  it("ohne ausdrückliche Bestätigung entsteht nichts", () => {
    const r = order({ acknowledged: false });
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("ausdrücklich") });
    expect(counts()).toEqual({ jobs: 0, orders: 0 });
    expect(getBudget(owner.workspaceId, "premium")).toMatchObject({ reservedCents: 0, spentCents: 0 });
  });
  it("auch ein truthy-ähnlicher Wert zählt nicht: nur true", () => {
    expect(order({ acknowledged: "true" as never }).ok).toBe(false);
    expect(order({ acknowledged: 1 as never }).ok).toBe(false);
    expect(counts().orders).toBe(0);
  });
  it("abweichende Summe (Preis geändert) erzwingt neue Bestätigung", () => {
    expect(order({ confirmedTotalCents: 150 })).toMatchObject({ ok: false, error: expect.stringContaining("Preis hat sich") });
    expect(counts().jobs).toBe(0);
  });
  it("nur Inhaber:in und Admins; Redakteure und Betrachter nicht", () => {
    for (const role of ["editor", "viewer"] as const) expect(order({}, { ...owner, role })).toMatchObject({ ok: false, error: expect.stringContaining("Admins") });
    expect(order({}, { ...owner, role: "admin" }).ok).toBe(true);
    expect(counts().orders).toBe(1);
  });
  it("mit Bestätigung: Job + Journal-Eintrag mit Snapshot, Reservierung nur im Premium-Budget", () => {
    const r = order();
    expect(r).toMatchObject({ ok: true, value: { totalCents: 300 } });
    expect(db.select().from(schema.generationJobs).get()).toMatchObject({ provider: "premium", status: "queued", estimatedCents: 300 });
    expect(db.select().from(schema.premiumOrders).get()).toMatchObject({ serviceId: "image_standard", quantity: 2, unitCents: 150, totalCents: 300, confirmedBy: owner.userId, scopeText: "2 × 1 Bild, 1024 × 1024" });
    expect(getBudget(owner.workspaceId, "premium")).toMatchObject({ reservedCents: 300 });
    expect(getBudget(owner.workspaceId, "generation")).toMatchObject({ reservedCents: 0 });
    expect(listPremiumJournal(owner.workspaceId)[0]).toMatchObject({ status: "ordered", priceCents: 300, chargedCents: 0 });
  });
  it("Zugriff ohne Abo/Testzeitraum blockiert Premium", () => {
    db.update(schema.workspaces).set({ createdAt: new Date(Date.now() - 90 * 86_400_000).toISOString() }).run();
    expect(order()).toMatchObject({ ok: false, error: expect.stringContaining("schreibgeschützt") });
    expect(counts().jobs).toBe(0);
  });
  it("über den normalen Job-Weg ist Premium nie startbar", () => {
    const r = startJob(owner, { suggestionId: null, provider: "premium", kind: "image", prompt: "x" });
    expect(r).toMatchObject({ ok: false });
    expect(counts()).toEqual({ jobs: 0, orders: 0 });
  });
});

describe("Premium-Budget getrennt vom Generierungs-Budget", () => {
  it("Standard: Limit 0 – ohne aktives Festlegen ist Premium gesperrt", () => {
    expect(getBudget(owner.workspaceId, "premium")).toMatchObject({ softCapCents: 0, hardCapCents: 0 });
    expect(order()).toMatchObject({ ok: false, error: expect.stringContaining("Premium-Limit") });
    expect(counts().jobs).toBe(0);
  });
  it("Lieferung bucht Premium-Budget, nicht das Generierungs-Budget; Journal zeigt berechneten Betrag", async () => {
    setLimit(2000, 3000);
    const r = order();
    if (!r.ok) throw new Error(r.error);
    await runJob(r.value.jobId);
    expect(getBudget(owner.workspaceId, "premium")).toMatchObject({ spentCents: 300, reservedCents: 0 });
    expect(getBudget(owner.workspaceId, "generation")).toMatchObject({ spentCents: 0, reservedCents: 0 });
    const [job] = listJobs(owner.workspaceId);
    expect(job).toMatchObject({ provider: "premium", status: "done", costCents: 300 });
    expect(job.assets.filter((a) => a.kind === "image")).toHaveLength(2);
    expect(listPremiumJournal(owner.workspaceId)[0]).toMatchObject({ status: "delivered", priceCents: 300, chargedCents: 300, model: expect.stringContaining("Mock") });
    expect(listPostableAssets(owner.workspaceId).every((a) => a.sandbox)).toBe(true);
  });
  it("Fehlgeschlagene Lieferung wird nicht berechnet", async () => {
    setLimit(2000, 3000);
    const r = order({ quantity: 1, confirmedTotalCents: 150 });
    if (!r.ok) throw new Error(r.error);
    setStorageForTests({ put: async () => { throw new Error("Speicher voll"); }, get: async () => Buffer.alloc(0), delete: async () => {} });
    await runJob(r.value.jobId);
    expect(getBudget(owner.workspaceId, "premium")).toMatchObject({ spentCents: 0, reservedCents: 0 });
    expect(listPremiumJournal(owner.workspaceId)[0]).toMatchObject({ status: "failed", chargedCents: 0, errorMessage: expect.stringContaining("Speicher") });
  });
  it("Hard-Cap stoppt: Reservierungen zählen, kein Überschreiten", () => {
    setLimit(200, 400);
    expect(order({ quantity: 2, confirmedTotalCents: 300 }).ok).toBe(true);
    expect(order({ quantity: 1, confirmedTotalCents: 150 })).toMatchObject({ ok: false, error: expect.stringContaining("Limit") });
    expect(counts().orders).toBe(1);
  });
  it("Video: ein Video mit Ton (Bild + Audio-Datei), Preis wie bestätigt", async () => {
    setLimit(2000, 3000);
    const r = order({ serviceId: "video_short", quantity: 1, confirmedTotalCents: 1200 });
    if (!r.ok) throw new Error(r.error);
    await runJob(r.value.jobId);
    expect(listJobs(owner.workspaceId)[0].assets.map((a) => a.kind).sort()).toEqual(["audio", "video"]);
    expect(getBudget(owner.workspaceId, "premium").spentCents).toBe(1200);
  });
  it("Eigene Keys blockiert (Hard-Cap) erzeugt keinen automatischen Premium-Auftrag", () => {
    setLimit(2000, 3000);
    setBudgetCaps("owner", owner.workspaceId, "generation", 0, 1);
    const r = startJob(owner, { suggestionId: null, provider: "sandbox", kind: "image", prompt: "x" });
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("Stopp-Limit") });
    expect(counts()).toEqual({ jobs: 0, orders: 0 });
    expect(getBudget(owner.workspaceId, "premium")).toMatchObject({ spentCents: 0, reservedCents: 0 });
  });
});

describe("Hinweise", () => {
  const b = (spent: number, hard = 1000, reserved = 0) => ({ softCapCents: Math.floor(hard / 2), hardCapCents: hard, spentCents: spent, reservedCents: reserved });

  it("Schwellen 80 % und 100 % des Premium-Budgets", () => {
    expect(premiumBudgetNotices(b(500))).toEqual([]);
    expect(premiumBudgetNotices(b(799))).toEqual([]);
    expect(premiumBudgetNotices(b(800))).toMatchObject([{ id: "premium-80", level: "warning", title: expect.stringContaining("80 %") }]);
    expect(premiumBudgetNotices(b(700, 1000, 150))).toMatchObject([{ id: "premium-80", title: expect.stringContaining("85 %") }]);
    expect(premiumBudgetNotices(b(1000))).toMatchObject([{ id: "premium-100", level: "danger" }]);
    expect(premiumBudgetNotices(b(0, 0))).toMatchObject([{ id: "premium-no-limit", level: "info" }]);
  });
  it("Vorschau vor dem Bestätigen: Danach-Stand", () => {
    expect(projectedPremiumNotices(b(0), 300)).toEqual([]);
    expect(projectedPremiumNotices(b(600), 250)).toMatchObject([{ id: "premium-after-80" }]);
    expect(projectedPremiumNotices(b(700), 300)).toMatchObject([{ id: "premium-after-100", level: "warning" }]);
    expect(projectedPremiumNotices(b(800), 300)).toMatchObject([{ id: "premium-over", level: "danger" }]);
    expect(projectedPremiumNotices(b(850), 50)).toEqual([]);
  });
  it("Quote enthält Hinweise zum Budgetstand danach", () => {
    setLimit(500, 1000);
    const q = quotePremium(owner.workspaceId, "image_hd", 3);
    expect(q).toMatchObject({ ok: true, value: { totalCents: 900, notices: [{ id: "premium-after-80" }] } });
  });
  it("Eigen-Key-Ausweg: Premium wird nur vorgeschlagen, nie automatisch gewählt", () => {
    expect(ownFallbackNotice({ hasRealKey: true, blocked: null, softCapReached: false })).toBeNull();
    expect(ownFallbackNotice({ hasRealKey: false, blocked: null, softCapReached: false })).toMatchObject({ id: "own-missing", text: expect.stringContaining("ausdrücklicher Bestätigung") });
    expect(ownFallbackNotice({ hasRealKey: true, blocked: "Hard-Cap erreicht.", softCapReached: true })).toMatchObject({ id: "own-blocked", level: "warning", text: expect.stringContaining("Hard-Cap erreicht.") });
    expect(ownFallbackNotice({ hasRealKey: true, blocked: null, softCapReached: true })).toMatchObject({ id: "own-soft" });
    expect(ownFallbackNotice({ hasRealKey: true, blocked: null, softCapReached: false, failed: true })).toMatchObject({ id: "own-failed", text: expect.stringContaining("keinen automatischen Wechsel") });
  });
});
