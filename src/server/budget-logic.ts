/** Reine Budget-Regeln ohne Datenbankzugriff (gut testbar). Beträge in Cent. */

export type BudgetLevel = "ok" | "soft" | "stopped";

export interface BudgetCaps {
  softCapCents: number;
  hardCapCents: number;
}

export interface BudgetUsage extends BudgetCaps {
  spentCents: number;
  /** Geschätzte Kosten laufender Jobs; zählen wie Verbrauch, damit parallele Jobs das Limit nicht umgehen. */
  reservedCents: number;
}

export const DEFAULT_CAPS = {
  generation: { softCapCents: 2000, hardCapCents: 3000 },
  ads: { softCapCents: 10000, hardCapCents: 15000 },
  /** Premium ist kostenpflichtig und startet bewusst ohne Limit: Inhaber:in/Admin legen es aktiv fest. */
  premium: { softCapCents: 0, hardCapCents: 0 },
} as const;

export const MAX_HARD_CAP_CENTS = 1_000_000;

export function budgetLevel(usedCents: number, caps: BudgetCaps): BudgetLevel {
  if (usedCents >= caps.hardCapCents) return "stopped";
  if (usedCents >= caps.softCapCents) return "soft";
  return "ok";
}

export const committedCents = (b: Pick<BudgetUsage, "spentCents" | "reservedCents">) => b.spentCents + b.reservedCents;

export type SpendDecision =
  | { allowed: true; levelAfter: "ok" | "soft" }
  | { allowed: false; reason: "hard_cap_reached" | "would_exceed_hard_cap" };

/** Darf ein Vorgang mit geschätzten Kosten `estimateCents` starten? Hard-Cap ist ein echter Stopp. */
export function checkSpend(b: BudgetUsage, estimateCents: number): SpendDecision {
  const committed = committedCents(b);
  if (committed >= b.hardCapCents) return { allowed: false, reason: "hard_cap_reached" };
  if (committed + estimateCents > b.hardCapCents) return { allowed: false, reason: "would_exceed_hard_cap" };
  const after = budgetLevel(committed + estimateCents, b);
  return { allowed: true, levelAfter: after === "soft" ? "soft" : "ok" };
}

export function describeDenied(reason: "hard_cap_reached" | "would_exceed_hard_cap"): string {
  return reason === "hard_cap_reached"
    ? "Das Generierungs-Budget für diesen Monat ist aufgebraucht (Hard-Cap). Erhöhe das Limit unter „KI & Budgets“, um fortzufahren."
    : "Dieser Auftrag würde das Hard-Cap des Monatsbudgets überschreiten. Erhöhe das Limit oder wähle einen günstigeren Anbieter.";
}

export function describePremiumDenied(reason: "hard_cap_reached" | "would_exceed_hard_cap", hardCapCents: number): string {
  if (hardCapCents === 0) return "Es ist noch kein Premium-Limit festgelegt. Inhaber:in oder Admins legen es unter „KI & Budgets“ fest.";
  return reason === "hard_cap_reached"
    ? "Das Premium-Budget für diesen Monat ist aufgebraucht. Erhöhe das Premium-Limit unter „KI & Budgets“, um fortzufahren."
    : "Dieser Auftrag würde das Premium-Limit des Monats überschreiten. Erhöhe das Limit oder wähle eine günstigere Leistung.";
}

/** Gültige Limits: ganze Cent-Beträge, 0 ≤ soft ≤ hard ≤ Obergrenze. */
export function validateCaps(softCapCents: number, hardCapCents: number): string | null {
  if (![softCapCents, hardCapCents].every((n) => Number.isInteger(n) && n >= 0)) return "Bitte gib gültige Beträge ein.";
  if (softCapCents > hardCapCents) return "Das Soft-Cap darf nicht höher sein als das Hard-Cap.";
  if (hardCapCents > MAX_HARD_CAP_CENTS) return "Das Hard-Cap ist zu hoch (max. 10.000 €).";
  return null;
}

/** Euro-Eingabe ("12,50" oder "12.5") in Cent; null bei ungültiger Eingabe. */
export function parseEuroToCents(input: string): number | null {
  const normalized = input.trim().replace(/\s/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  return Math.round(parseFloat(normalized) * 100);
}

/** Abrechnungsmonat "YYYY-MM" in Europe/Vienna. */
export function periodOf(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Vienna", year: "numeric", month: "2-digit" }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return `${get("year")}-${get("month")}`;
}
