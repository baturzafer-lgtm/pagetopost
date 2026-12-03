import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { openDb, schema } from "@/db";
import { eq } from "drizzle-orm";

let db: ReturnType<typeof openDb>;
vi.mock("@/db", async (orig) => {
  const mod = await orig<typeof import("@/db")>();
  return { ...mod, getDb: () => db };
});

import { sandboxAdapter } from "../ai/sandbox";
import { startJob } from "../jobs";
import { approvePost, createPost, listPosts, publishNow, runDuePosts, schedulePost } from "../posts";
import { connectSandbox } from "../social";
import { importSource } from "../sources";
import { registerUser } from "../users";
import { createWorkspace } from "../workspaces";
import { billingConfig, getPlans, monthsForStripePrice } from "./plans";
import { activateDevSubscription, addMonths, cancelDevSubscription, ensureAccess, getAccess, getSubscription } from "./subscription";
import { createCheckoutSession, createPortalSession, signStripePayload, verifyStripeSignature } from "./stripe";
import { handleStripeEvent, mapStripeStatus, type StripeEvent } from "./webhook";

const DAY = 86_400_000;
let wsId: string;
let userId: string;
beforeEach(async () => {
  db = openDb(":memory:");
  const u = await registerUser({ email: "a@x.de", name: "A", password: "geheim123" });
  userId = u.id;
  const ws = createWorkspace(u.id, "Café");
  if (!ws.ok) throw new Error();
  wsId = ws.value.id;
});
afterEach(() => {
  for (const k of ["STRIPE_SECRET_KEY", "STRIPE_PRICE_1", "STRIPE_PRICE_3", "STRIPE_PRICE_6", "STRIPE_PRICE_12", "BILLING_DEV_MODE", "PLAN_PRICE_6_CENTS", "TRIAL_DAYS"]) delete process.env[k];
  vi.unstubAllEnvs();
});
const expireTrial = () => db.update(schema.workspaces).set({ createdAt: new Date(Date.now() - 30 * DAY).toISOString() }).run();
const setStripeEnv = () => {
  process.env.STRIPE_SECRET_KEY = "sk_test_GEHEIM";
  for (const m of [1, 3, 6, 12]) process.env[`STRIPE_PRICE_${m}`] = `price_${m}`;
};

describe("Pläne und Konfiguration", () => {
  it("vier Laufzeiten mit Platzhalterpreisen, per Env überschreibbar", () => {
    expect(getPlans().map((p) => p.months)).toEqual([1, 3, 6, 12]);
    process.env.PLAN_PRICE_6_CENTS = "2000";
    const six = getPlans().find((p) => p.months === 6)!;
    expect(six).toMatchObject({ pricePerMonthCents: 2000, totalCents: 12000 });
  });
  it("Dev-Modus nur ohne Stripe und nie in Produktion ohne Freigabe", () => {
    expect(billingConfig().devMode).toBe(true);
    setStripeEnv();
    expect(billingConfig()).toMatchObject({ stripeCheckout: true, devMode: false });
    expect(monthsForStripePrice("price_6")).toBe(6);
    expect(monthsForStripePrice("price_x")).toBeNull();
    delete process.env.STRIPE_SECRET_KEY;
    vi.stubEnv("NODE_ENV", "production");
    expect(billingConfig().devMode).toBe(false);
    process.env.BILLING_DEV_MODE = "true";
    expect(billingConfig().devMode).toBe(true);
  });
});

describe("Gating im Server", () => {
  it("im Testzeitraum ist alles erlaubt", () => {
    expect(ensureAccess(wsId).ok).toBe(true);
    expect(getAccess(wsId).reason).toBe("trial");
  });
  it("nach Testende: nichts Neues (Import, Jobs, Beiträge, Freigabe, Senden), Lesen bleibt", async () => {
    connectSandbox("owner", wsId, "facebook");
    const actor = { userId, role: "owner" as const, workspaceId: wsId };
    const post = createPost(actor, { platform: "facebook", caption: "Vorher angelegt" });
    if (!post.ok) throw new Error();
    expireTrial();
    expect(getAccess(wsId)).toMatchObject({ level: "readonly", reason: "trial_expired" });
    const ws = { id: wsId } as never;
    expect(await importSource(ws, "https://example.com")).toMatchObject({ ok: false, error: expect.stringContaining("schreibgeschützt") });
    expect(startJob(actor, { suggestionId: null, provider: "sandbox", kind: "image", prompt: "x" }, sandboxAdapter(0))).toMatchObject({ ok: false });
    expect(createPost(actor, { platform: "facebook", caption: "neu" })).toMatchObject({ ok: false });
    expect(approvePost(actor, post.value.id)).toMatchObject({ ok: false });
    expect(publishNow(actor, post.value.id)).toMatchObject({ ok: false });
    expect(schedulePost(actor, post.value.id, new Date(Date.now() + 60_000))).toMatchObject({ ok: false });
    expect(listPosts(wsId)).toHaveLength(1);
  });
  it("Scheduler sendet für Workspaces ohne Zugriff nichts", async () => {
    connectSandbox("owner", wsId, "facebook");
    const actor = { userId, role: "owner" as const, workspaceId: wsId };
    const p = createPost(actor, { platform: "facebook", caption: "Geplant" });
    if (!p.ok) throw new Error();
    schedulePost(actor, p.value.id, new Date(Date.now() + 60_000));
    expireTrial();
    expect(await runDuePosts({ now: () => new Date(Date.now() + 2 * 60_000) })).toBe(0);
    expect(listPosts(wsId)[0]).toMatchObject({ status: "failed", errorMessage: expect.stringContaining("Abo") });
  });
});

describe("Dev-Test-Abo", () => {
  it("aktiviert, schaltet frei, kündigt zum Periodenende; nur Admin/Owner", () => {
    expireTrial();
    expect(activateDevSubscription("editor", wsId, 3)).toMatchObject({ ok: false });
    expect(activateDevSubscription("owner", wsId, 3).ok).toBe(true);
    expect(getAccess(wsId)).toMatchObject({ level: "full", reason: "subscription" });
    expect(getSubscription(wsId)).toMatchObject({ source: "dev", planMonths: 3 });
    expect(cancelDevSubscription("owner", wsId).ok).toBe(true);
    expect(getAccess(wsId)).toMatchObject({ level: "full", reason: "ending" });
  });
  it("ist mit Stripe-Keys oder in Produktion gesperrt", () => {
    setStripeEnv();
    expect(activateDevSubscription("owner", wsId, 1)).toMatchObject({ ok: false });
  });
  it("addMonths klemmt auf Monatsende", () => {
    expect(addMonths(new Date("2027-01-31T10:00:00Z"), 1).toISOString()).toBe("2027-02-28T10:00:00.000Z");
    expect(addMonths(new Date("2027-03-15T10:00:00Z"), 12).toISOString()).toBe("2028-03-15T10:00:00.000Z");
  });
});

describe("Stripe-Signatur", () => {
  const secret = "whsec_test";
  const payload = JSON.stringify({ id: "evt_1" });
  it("akzeptiert gültige, lehnt falsche/alte/manipulierte ab", () => {
    const now = Date.now();
    const header = signStripePayload(payload, secret, now);
    expect(verifyStripeSignature(payload, header, secret, now)).toBe(true);
    expect(verifyStripeSignature(`${payload} `, header, secret, now)).toBe(false);
    expect(verifyStripeSignature(payload, header, "whsec_other", now)).toBe(false);
    expect(verifyStripeSignature(payload, header, secret, now + 10 * 60_000)).toBe(false);
    expect(verifyStripeSignature(payload, null, secret, now)).toBe(false);
    expect(verifyStripeSignature(payload, "t=abc,v1=zz", secret, now)).toBe(false);
    expect(verifyStripeSignature(payload, `${header},v1=deadbeef`, secret, now)).toBe(true);
  });
});

describe("Stripe-Webhook-Logik", () => {
  const t0 = Math.floor(Date.now() / 1000);
  const periodEnd = t0 + 90 * 86400;
  const ev = (id: string, type: string, object: Record<string, unknown>, created = t0): StripeEvent => ({ id, type, created, data: { object } });
  const subObj = (over: Record<string, unknown> = {}) => ({
    id: "sub_1", customer: "cus_1", status: "active", cancel_at_period_end: false, metadata: { workspaceId: wsId, planMonths: "3" },
    items: { data: [{ price: { id: "price_3" }, current_period_end: periodEnd }] }, ...over,
  });
  beforeEach(setStripeEnv);

  it("Checkout abgeschlossen verknüpft Kunde und Abo", () => {
    const r = handleStripeEvent(ev("e1", "checkout.session.completed", { mode: "subscription", client_reference_id: wsId, customer: "cus_1", subscription: "sub_1", payment_status: "paid", metadata: { planMonths: "6" } }));
    expect(r.status).toBe("processed");
    expect(getSubscription(wsId)).toMatchObject({ source: "stripe", status: "active", stripeCustomerId: "cus_1", stripeSubscriptionId: "sub_1", planMonths: 6 });
    expect(getAccess(wsId).level).toBe("full");
  });
  it("Subscription-Events setzen Status, Periode, Plan aus der Preis-ID und Kündigungsvormerkung", () => {
    handleStripeEvent(ev("e1", "customer.subscription.created", subObj()));
    expect(getSubscription(wsId)).toMatchObject({ status: "active", planMonths: 3, currentPeriodEnd: new Date(periodEnd * 1000).toISOString(), cancelAtPeriodEnd: false });
    handleStripeEvent(ev("e2", "customer.subscription.updated", subObj({ cancel_at_period_end: true }), t0 + 1));
    expect(getAccess(wsId)).toMatchObject({ level: "full", reason: "ending" });
    handleStripeEvent(ev("e3", "customer.subscription.updated", subObj({ status: "past_due" }), t0 + 2));
    expect(getAccess(wsId)).toMatchObject({ reason: "past_due" });
    handleStripeEvent(ev("e4", "customer.subscription.deleted", subObj({ status: "canceled" }), t0 + 3));
    expect(getAccess(wsId)).toMatchObject({ level: "readonly", reason: "canceled" });
  });
  it("löst den Workspace auch ohne Metadaten über Abo-/Kunden-ID auf", () => {
    handleStripeEvent(ev("e1", "customer.subscription.created", subObj()));
    const r = handleStripeEvent(ev("e2", "customer.subscription.updated", subObj({ metadata: {}, status: "past_due" }), t0 + 1));
    expect(r.status).toBe("processed");
    expect(getSubscription(wsId)?.status).toBe("past_due");
  });
  it("Duplikate (gleiche Event-ID) werden nicht erneut angewandt", () => {
    handleStripeEvent(ev("e1", "customer.subscription.created", subObj()));
    db.update(schema.subscriptions).set({ status: "past_due" }).run();
    expect(handleStripeEvent(ev("e1", "customer.subscription.created", subObj()))).toMatchObject({ status: "duplicate" });
    expect(getSubscription(wsId)?.status).toBe("past_due");
  });
  it("veraltete Events überschreiben neuere Zustände nicht", () => {
    handleStripeEvent(ev("e2", "customer.subscription.updated", subObj({ status: "past_due" }), t0 + 10));
    expect(handleStripeEvent(ev("e1", "customer.subscription.created", subObj(), t0))).toMatchObject({ status: "stale" });
    expect(getSubscription(wsId)?.status).toBe("past_due");
  });
  it("invoice.payment_failed markiert Zahlung offen; unbekannte Workspaces und Typen sind harmlos", () => {
    handleStripeEvent(ev("e1", "customer.subscription.created", subObj()));
    handleStripeEvent(ev("e2", "invoice.payment_failed", { subscription: "sub_1", customer: "cus_1" }, t0 + 1));
    expect(getSubscription(wsId)?.status).toBe("past_due");
    expect(handleStripeEvent(ev("e3", "customer.subscription.created", subObj({ metadata: { workspaceId: "fremd" }, id: "sub_x", customer: "cus_x" })))).toMatchObject({ status: "unknown_workspace" });
    expect(handleStripeEvent(ev("e4", "charge.refunded", {}))).toMatchObject({ status: "ignored" });
  });
  it("ein spät eintreffendes „deleted“ der alten Abo-ID beendet das neue Abo nicht", () => {
    handleStripeEvent(ev("e1", "customer.subscription.created", subObj({ id: "sub_new" }), t0 + 5));
    const r = handleStripeEvent(ev("e2", "customer.subscription.deleted", subObj({ id: "sub_old", status: "canceled" }), t0 + 6));
    expect(r.status).toBe("ignored");
    expect(getSubscription(wsId)).toMatchObject({ status: "active", stripeSubscriptionId: "sub_new" });
  });
  it("Fehler in der Verarbeitung rollen zurück, damit Stripe erneut senden darf", () => {
    const bad = ev("e1", "customer.subscription.created", subObj({ items: { data: [{ price: { id: "price_3" }, current_period_end: periodEnd }] } }));
    db.run("ALTER TABLE subscriptions RENAME TO subscriptions_x" as never);
    expect(() => handleStripeEvent(bad)).toThrow();
    db.run("ALTER TABLE subscriptions_x RENAME TO subscriptions" as never);
    expect(db.select().from(schema.stripeEvents).where(eq(schema.stripeEvents.id, "e1")).all()).toHaveLength(0);
  });
  it("mapStripeStatus", () => {
    expect(["active", "trialing", "past_due", "unpaid", "incomplete", "canceled", "incomplete_expired", "paused"].map(mapStripeStatus)).toEqual(["active", "active", "past_due", "past_due", "incomplete", "canceled", "canceled", "canceled"]);
  });
});

describe("Stripe-Client", () => {
  const okFetch = (url: string) => vi.fn(async () => new Response(JSON.stringify({ url }), { status: 200 })) as unknown as typeof fetch;
  it("Checkout: Abo-Modus, Preis-ID, Workspace-Referenz, Auth-Header", async () => {
    setStripeEnv();
    const f = okFetch("https://checkout.stripe.com/c/1");
    const url = await createCheckoutSession({ workspaceId: wsId, months: 6, email: "a@x.de", appUrl: "https://app.example" }, f);
    expect(url).toBe("https://checkout.stripe.com/c/1");
    const [endpoint, init] = (f as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit];
    expect(endpoint).toBe("https://api.stripe.com/v1/checkout/sessions");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer sk_test_GEHEIM");
    const params = new URLSearchParams(String(init.body));
    expect(params.get("mode")).toBe("subscription");
    expect(params.get("line_items[0][price]")).toBe("price_6");
    expect(params.get("client_reference_id")).toBe(wsId);
    expect(params.get("subscription_data[metadata][planMonths]")).toBe("6");
    expect(params.get("customer_email")).toBe("a@x.de");
    expect(params.get("success_url")).toBe("https://app.example/billing?checkout=success");
  });
  it("Portal und Fehler ohne Key-Leck", async () => {
    setStripeEnv();
    expect(await createPortalSession({ customerId: "cus_1", appUrl: "https://app.example" }, okFetch("https://billing.stripe.com/p/1"))).toBe("https://billing.stripe.com/p/1");
    const bad = (async () => new Response(JSON.stringify({ error: { message: "Invalid key sk_test_GEHEIM" } }), { status: 401 })) as unknown as typeof fetch;
    await expect(createPortalSession({ customerId: "c", appUrl: "x" }, bad)).rejects.toThrow(/^Stripe: Invalid key \[…\]$/);
  });
});
