import { and, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Budget, Role } from "@/lib/types";
import { ensureAccess } from "../billing/subscription";
import { getBudget } from "../budget";
import { checkSpend, describePremiumDenied } from "../budget-logic";
import { promptFromSuggestion } from "../jobs";
import type { Result } from "../workspaces";
import { canEditWorkspace } from "../permissions";
import { getPremiumService, getPremiumServices, premiumEnabled } from "./catalog";
import { orderTotal, premiumBudgetNotices, projectedPremiumNotices, type Notice, type PremiumServiceInfo } from "./logic";

const { generationJobs, premiumOrders, contentSuggestions } = schema;
const fail = (error: string) => ({ ok: false as const, error });
const MAX_PROMPT = 900;

export interface PremiumQuote {
  service: PremiumServiceInfo;
  quantity: number;
  unitCents: number;
  totalCents: number;
  budget: Budget;
  /** Gesetzt, wenn der Auftrag so nicht startbar ist (Limit). */
  denied: string | null;
  notices: Notice[];
}

function validQuantity(service: PremiumServiceInfo, quantity: number) {
  return Number.isInteger(quantity) && quantity >= 1 && quantity <= service.maxQuantity;
}

/** Berechnet Umfang, Preis und Budget-Auswirkung. Nur Anzeige; der Auftrag entsteht erst durch `startPremiumOrder`. */
export function quotePremium(workspaceId: string, serviceId: string, quantity: number, now = new Date()): Result<PremiumQuote> {
  if (!premiumEnabled()) return fail("Premium ist auf diesem Server nicht aktiviert.");
  const service = getPremiumService(serviceId);
  if (!service) return fail("Unbekannte Premium-Leistung.");
  if (!validQuantity(service, quantity)) return fail(`Bitte wähle 1 bis ${service.maxQuantity} Stück.`);
  const budget = getBudget(workspaceId, "premium", now);
  const totalCents = orderTotal(service.unitCents, quantity);
  const decision = checkSpend(budget, totalCents);
  return {
    ok: true,
    value: {
      service, quantity, unitCents: service.unitCents, totalCents, budget,
      denied: decision.allowed ? null : describePremiumDenied(decision.reason, budget.hardCapCents),
      notices: projectedPremiumNotices(budget, totalCents),
    },
  };
}

export interface StartPremiumInput {
  serviceId: string;
  quantity: number;
  suggestionId: string | null;
  prompt?: string;
  /** Muss durch den aktiven Klick auf „Kostenpflichtig beauftragen“ gesetzt werden. */
  acknowledged: boolean;
  /** Gesamtpreis, den der Nutzer in der Bestätigung gesehen hat. */
  confirmedTotalCents: number;
}

export interface StartPremiumResult {
  jobId: string;
  orderId: string;
  totalCents: number;
  notices: Notice[];
}

/**
 * Legt einen Premium-Auftrag an. Ohne ausdrückliche Bestätigung (acknowledged + passender Gesamtpreis)
 * entsteht nichts, es wird nichts reserviert und nichts berechnet.
 */
export function startPremiumOrder(
  actor: { userId: string; role: Role; workspaceId: string },
  input: StartPremiumInput,
  now = new Date(),
): Result<StartPremiumResult> {
  if (!canEditWorkspace(actor.role)) return fail("Kostenpflichtige Premium-Aufträge können nur Inhaber:in und Admins bestätigen.");
  const access = ensureAccess(actor.workspaceId, now);
  if (!access.ok) return access;
  const quote = quotePremium(actor.workspaceId, input.serviceId, input.quantity, now);
  if (!quote.ok) return quote;
  if (input.acknowledged !== true) return fail("Bitte bestätige den Auftrag ausdrücklich mit „Kostenpflichtig beauftragen“. Es wurde nichts gestartet und nichts berechnet.");
  if (input.confirmedTotalCents !== quote.value.totalCents) return fail("Der Preis hat sich seit deiner Ansicht geändert. Bitte prüfe die neue Summe und bestätige erneut. Es wurde nichts berechnet.");

  const db = getDb();
  let prompt = (input.prompt ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_PROMPT);
  if (input.suggestionId) {
    const s = db.select().from(contentSuggestions).where(and(eq(contentSuggestions.id, input.suggestionId), eq(contentSuggestions.workspaceId, actor.workspaceId))).get();
    if (!s) return fail("Vorschlag nicht gefunden.");
    prompt ||= promptFromSuggestion(s);
  }
  if (!prompt) return fail("Bitte gib eine Beschreibung an.");

  const { service, totalCents } = quote.value;
  return db.transaction((tx) => {
    const budget = getBudget(actor.workspaceId, "premium", now, tx);
    const decision = checkSpend(budget, totalCents);
    if (!decision.allowed) return fail(describePremiumDenied(decision.reason, budget.hardCapCents));
    const jobId = crypto.randomUUID();
    const orderId = crypto.randomUUID();
    tx.insert(generationJobs).values({
      id: jobId, workspaceId: actor.workspaceId, suggestionId: input.suggestionId, createdBy: actor.userId, provider: "premium", kind: service.kind,
      prompt, status: "queued", estimatedCents: totalCents, costCents: 0, errorMessage: null, createdAt: now.toISOString(), startedAt: null, finishedAt: null,
    }).run();
    tx.insert(premiumOrders).values({
      id: orderId, workspaceId: actor.workspaceId, jobId, serviceId: service.id, serviceLabel: service.label,
      scopeText: input.quantity > 1 ? `${input.quantity} × ${service.scope}` : service.scope, model: service.model, quantity: input.quantity,
      unitCents: service.unitCents, totalCents, confirmedBy: actor.userId, confirmedAt: now.toISOString(),
    }).run();
    const after = getBudget(actor.workspaceId, "premium", now, tx);
    return { ok: true as const, value: { jobId, orderId, totalCents, notices: premiumBudgetNotices(after) } };
  });
}

export type JournalStatus = "ordered" | "running" | "delivered" | "failed";

export interface JournalEntry {
  id: string;
  date: string;
  serviceLabel: string;
  scope: string;
  model: string;
  quantity: number;
  /** Bestätigter Preis. */
  priceCents: number;
  /** Tatsächlich berechnet: nur gelieferte Aufträge. */
  chargedCents: number;
  status: JournalStatus;
  errorMessage: string | null;
}

export function listPremiumJournal(workspaceId: string, limit = 100): JournalEntry[] {
  const rows = getDb()
    .select({ o: premiumOrders, status: generationJobs.status, cost: generationJobs.costCents, error: generationJobs.errorMessage })
    .from(premiumOrders)
    .innerJoin(generationJobs, eq(premiumOrders.jobId, generationJobs.id))
    .where(eq(premiumOrders.workspaceId, workspaceId))
    .orderBy(desc(premiumOrders.confirmedAt))
    .limit(limit)
    .all();
  return rows.map(({ o, status, cost, error }) => ({
    id: o.id, date: o.confirmedAt, serviceLabel: o.serviceLabel, scope: o.scopeText, model: o.model, quantity: o.quantity, priceCents: o.totalCents,
    chargedCents: status === "done" ? cost : 0,
    status: status === "queued" ? "ordered" : status === "running" ? "running" : status === "done" ? "delivered" : "failed",
    errorMessage: error,
  }));
}

export { getPremiumServices, premiumEnabled };

export interface PremiumInfo {
  enabled: boolean;
  canOrder: boolean;
  services: PremiumServiceInfo[];
  budget: Budget;
}

export function getPremiumInfo(workspaceId: string, role: Role, now = new Date()): PremiumInfo {
  return { enabled: premiumEnabled(), canOrder: canEditWorkspace(role), services: getPremiumServices(), budget: getBudget(workspaceId, "premium", now) };
}
