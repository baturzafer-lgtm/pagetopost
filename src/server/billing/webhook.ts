import { and, eq, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { DbLike } from "../budget";
import { monthsForStripePrice } from "./plans";
import type { SubStatus } from "./access-logic";

const { subscriptions, stripeEvents, workspaces } = schema;

export interface StripeEvent {
  id: string;
  type: string;
  created: number;
  data: { object: Record<string, unknown> };
}

export type WebhookOutcome = { status: "processed" | "ignored" | "duplicate" | "stale" | "unknown_workspace"; detail?: string };

const str = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});

export function mapStripeStatus(s: unknown): SubStatus {
  switch (s) {
    case "active":
    case "trialing":
      return "active";
    case "past_due":
    case "unpaid":
      return "past_due";
    case "incomplete":
      return "incomplete";
    default:
      return "canceled";
  }
}

function findSubscription(db: DbLike, ids: { workspaceId?: string | null; subscriptionId?: string | null; customerId?: string | null }) {
  const conds = [
    ids.workspaceId ? eq(subscriptions.workspaceId, ids.workspaceId) : undefined,
    ids.subscriptionId ? eq(subscriptions.stripeSubscriptionId, ids.subscriptionId) : undefined,
    ids.customerId ? eq(subscriptions.stripeCustomerId, ids.customerId) : undefined,
  ].filter((c) => !!c);
  return conds.length ? db.select().from(subscriptions).where(or(...conds)).get() : undefined;
}

function workspaceExists(db: DbLike, id: string | null): id is string {
  return !!id && !!db.select({ id: workspaces.id }).from(workspaces).where(eq(workspaces.id, id)).get();
}

const periodEndOf = (sub: Record<string, unknown>): string | null => {
  const item = obj(obj(sub.items).data instanceof Array ? (obj(sub.items).data as unknown[])[0] : undefined);
  const seconds = typeof sub.current_period_end === "number" ? sub.current_period_end : typeof item.current_period_end === "number" ? item.current_period_end : null;
  return seconds ? new Date(seconds * 1000).toISOString() : null;
};

function applyEvent(db: DbLike, event: StripeEvent, now: Date): WebhookOutcome {
  const o = obj(event.data.object);
  const nowIso = now.toISOString();

  if (event.type === "checkout.session.completed") {
    if (o.mode !== "subscription") return { status: "ignored", detail: "kein Abo-Checkout" };
    const workspaceId = str(o.client_reference_id) ?? str(obj(o.metadata).workspaceId);
    if (!workspaceExists(db, workspaceId)) return { status: "unknown_workspace" };
    const months = Number(obj(o.metadata).planMonths) || null;
    const existing = findSubscription(db, { workspaceId });
    if (existing && existing.lastEventAt > event.created) return { status: "stale" };
    const paid = o.payment_status === "paid" || o.payment_status === "no_payment_required";
    const ids = { stripeCustomerId: str(o.customer), stripeSubscriptionId: str(o.subscription) };
    if (existing) {
      db.update(subscriptions).set({ source: "stripe", ...ids, ...(months ? { planMonths: months } : {}), ...(existing.source === "dev" ? { status: paid ? "active" : "incomplete", currentPeriodEnd: null, cancelAtPeriodEnd: false } : {}), lastEventAt: event.created, updatedAt: nowIso }).where(eq(subscriptions.workspaceId, workspaceId)).run();
    } else {
      db.insert(subscriptions).values({ workspaceId, source: "stripe", status: paid ? "active" : "incomplete", planMonths: months, currentPeriodEnd: null, cancelAtPeriodEnd: false, ...ids, lastEventAt: event.created, updatedAt: nowIso }).run();
    }
    return { status: "processed" };
  }

  if (event.type.startsWith("customer.subscription.")) {
    if (!["created", "updated", "deleted"].includes(event.type.slice("customer.subscription.".length))) return { status: "ignored" };
    const subscriptionId = str(o.id);
    const customerId = str(o.customer);
    const meta = obj(o.metadata);
    const existing = findSubscription(db, { workspaceId: str(meta.workspaceId), subscriptionId, customerId });
    const workspaceId = str(meta.workspaceId) ?? existing?.workspaceId ?? null;
    if (!workspaceExists(db, workspaceId)) return { status: "unknown_workspace" };
    if (existing && existing.lastEventAt > event.created) return { status: "stale" };
    const status = event.type.endsWith(".deleted") ? ("canceled" as const) : mapStripeStatus(o.status);
    if (existing?.stripeSubscriptionId && subscriptionId && existing.stripeSubscriptionId !== subscriptionId && status === "canceled") return { status: "ignored", detail: "alte Abo-Instanz" };
    const price = str(obj(obj(obj(o.items).data instanceof Array ? (obj(o.items).data as unknown[])[0] : undefined).price).id);
    const months = monthsForStripePrice(price) ?? (Number(meta.planMonths) || existing?.planMonths || null);
    const values = {
      source: "stripe" as const,
      status,
      planMonths: months,
      currentPeriodEnd: periodEndOf(o),
      cancelAtPeriodEnd: o.cancel_at_period_end === true,
      stripeCustomerId: customerId ?? existing?.stripeCustomerId ?? null,
      stripeSubscriptionId: subscriptionId ?? existing?.stripeSubscriptionId ?? null,
      lastEventAt: event.created,
      updatedAt: nowIso,
    };
    db.insert(subscriptions).values({ workspaceId, ...values }).onConflictDoUpdate({ target: subscriptions.workspaceId, set: values }).run();
    return { status: "processed" };
  }

  if (event.type === "invoice.payment_failed") {
    const existing = findSubscription(db, { subscriptionId: str(o.subscription), customerId: str(o.customer) });
    if (!existing) return { status: "unknown_workspace" };
    if (existing.lastEventAt > event.created) return { status: "stale" };
    db.update(subscriptions).set({ status: existing.status === "canceled" ? "canceled" : "past_due", lastEventAt: event.created, updatedAt: nowIso }).where(and(eq(subscriptions.workspaceId, existing.workspaceId))).run();
    return { status: "processed" };
  }

  return { status: "ignored" };
}

/**
 * Verarbeitet ein bereits signaturgeprüftes Stripe-Event genau einmal (Event-ID als Idempotenzschlüssel).
 * Alles läuft in einer Transaktion: Wirft die Verarbeitung, wird die ID nicht gemerkt und Stripe darf erneut senden.
 * Veraltete Events (älter als der zuletzt angewandte Stand) ändern nichts.
 */
export function handleStripeEvent(event: StripeEvent, now = new Date(), db = getDb()): WebhookOutcome {
  return db.transaction((tx) => {
    const inserted = tx.insert(stripeEvents).values({ id: event.id, type: event.type, processedAt: now.toISOString() }).onConflictDoNothing().run();
    if (inserted.changes === 0) return { status: "duplicate" } as WebhookOutcome;
    return applyEvent(tx, event, now);
  });
}
