import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { PlanMonths, Role } from "@/lib/types";
import { canEditWorkspace } from "../permissions";
import type { Result } from "../workspaces";
import { computeAccess, type Access, type SubscriptionState } from "./access-logic";
import { billingConfig } from "./plans";

const { subscriptions, workspaces } = schema;
export type SubscriptionRow = typeof subscriptions.$inferSelect;

export const getSubscription = (workspaceId: string): SubscriptionRow | undefined =>
  getDb().select().from(subscriptions).where(eq(subscriptions.workspaceId, workspaceId)).get();

const toState = (r: SubscriptionRow): SubscriptionState => ({
  status: r.status, planMonths: r.planMonths, currentPeriodEnd: r.currentPeriodEnd, cancelAtPeriodEnd: r.cancelAtPeriodEnd, source: r.source,
});

export function getAccess(workspaceId: string, now = new Date()): Access {
  const ws = getDb().select({ createdAt: workspaces.createdAt }).from(workspaces).where(eq(workspaces.id, workspaceId)).get();
  if (!ws) return computeAccess({ subscription: { status: "canceled", planMonths: null, currentPeriodEnd: null, cancelAtPeriodEnd: false, source: "dev" }, workspaceCreatedAt: new Date(0).toISOString(), trialDays: 0, now });
  const sub = getSubscription(workspaceId);
  return computeAccess({ subscription: sub ? toState(sub) : null, workspaceCreatedAt: ws.createdAt, trialDays: billingConfig().trialDays, now });
}

export const hasFullAccess = (workspaceId: string, now = new Date()) => getAccess(workspaceId, now).level === "full";

/** Schreibende Aktionen, die etwas Neues erzeugen oder veröffentlichen, laufen hierüber. */
export function ensureAccess(workspaceId: string, now = new Date()): Result {
  const access = getAccess(workspaceId, now);
  if (access.level === "full") return { ok: true };
  return { ok: false, error: `${access.message} Unter „Abo & Billing“ kannst du ein Abo abschließen; Lesen und Löschen bleiben möglich.` };
}

export function addMonths(date: Date, months: number): Date {
  const d = new Date(date.getTime());
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d;
}

const DEV_ONLY = "Das Test-Abo ist nur im Dev-Modus ohne Stripe verfügbar.";
const NO_RIGHTS = "Nur Inhaber:in und Admins können das Abo verwalten.";

/** Dev-Modus: aktiviert ein Abo ohne Zahlung. Wird in der UI klar als Test gekennzeichnet. */
export function activateDevSubscription(role: Role, workspaceId: string, months: PlanMonths, now = new Date()): Result {
  if (!canEditWorkspace(role)) return { ok: false, error: NO_RIGHTS };
  if (!billingConfig().devMode) return { ok: false, error: DEV_ONLY };
  const values = {
    source: "dev" as const, status: "active" as const, planMonths: months, currentPeriodEnd: addMonths(now, months).toISOString(),
    cancelAtPeriodEnd: false, stripeCustomerId: null, stripeSubscriptionId: null, lastEventAt: 0, updatedAt: now.toISOString(),
  };
  getDb().insert(subscriptions).values({ workspaceId, ...values }).onConflictDoUpdate({ target: subscriptions.workspaceId, set: values }).run();
  return { ok: true };
}

export function cancelDevSubscription(role: Role, workspaceId: string, now = new Date()): Result {
  if (!canEditWorkspace(role)) return { ok: false, error: NO_RIGHTS };
  const sub = getSubscription(workspaceId);
  if (!sub || sub.source !== "dev") return { ok: false, error: DEV_ONLY };
  getDb().update(subscriptions).set({ cancelAtPeriodEnd: true, updatedAt: now.toISOString() }).where(eq(subscriptions.workspaceId, workspaceId)).run();
  return { ok: true };
}
