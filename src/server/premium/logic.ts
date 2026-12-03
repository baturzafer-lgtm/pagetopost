import { budgetLevel, committedCents, type BudgetUsage } from "../budget-logic";

/** Reine, client-taugliche Premium-Regeln: Hinweise und Prozentwerte. Keine Server-Imports. */

export interface PremiumServiceInfo {
  id: string;
  kind: "image" | "video";
  label: string;
  /** Umfang je Einheit, z. B. „1 Bild, 1024 × 1024“ oder „Video 8 Sekunden mit Ton“. */
  scope: string;
  quality: string;
  model: string;
  unitCents: number;
  maxQuantity: number;
}

export type NoticeLevel = "info" | "warning" | "danger";

export interface Notice {
  id: string;
  level: NoticeLevel;
  title: string;
  text: string;
}

export const PREMIUM_WARN_PERCENT = 80;

export const percentOf = (used: number, hard: number) => (hard <= 0 ? (used > 0 ? 100 : 0) : Math.min(999, Math.floor((used / hard) * 100)));

export const orderTotal = (unitCents: number, quantity: number) => unitCents * quantity;

export const SWITCH_TO_PREMIUM_NOTICE: Notice = {
  id: "switch-to-premium",
  level: "warning",
  title: "Du wechselst zu Premium (kostenpflichtig)",
  text: "Bisher nutzt du deine eigenen KI-Accounts. Die Kosten dafür laufen bei deinem Anbieter. Premium-Leistungen erzeugt PageToPost mit eigenen Modellen und berechnet sie dir zusätzlich. Vor dem Start siehst du Umfang und Preis und musst ausdrücklich bestätigen.",
};

export const OWN_ACCOUNTS_NOTICE: Notice = {
  id: "switch-to-own",
  level: "info",
  title: "Eigene KI-Accounts",
  text: "Die Kosten laufen bei deinem KI-Anbieter und zählen gegen dein Generierungs-Budget.",
};

/** Hinweise zum Premium-Budget des laufenden Monats (Schwellen 80 % und 100 %). */
export function premiumBudgetNotices(b: BudgetUsage): Notice[] {
  if (b.hardCapCents === 0) {
    return [{ id: "premium-no-limit", level: "info", title: "Noch kein Premium-Limit", text: "Premium ist erst nutzbar, wenn Inhaber:in oder Admins unter „KI & Budgets“ ein monatliches Premium-Limit festlegen." }];
  }
  const used = committedCents(b);
  const pct = percentOf(used, b.hardCapCents);
  if (budgetLevel(used, b) === "stopped") {
    return [{ id: "premium-100", level: "danger", title: "Premium-Budget aufgebraucht (100 %)", text: "Neue Premium-Aufträge sind gestoppt, bis das Limit erhöht wird oder ein neuer Monat beginnt. Es wird nichts automatisch weiter berechnet." }];
  }
  if (pct >= PREMIUM_WARN_PERCENT) {
    return [{ id: "premium-80", level: "warning", title: `${pct} % des Premium-Budgets verbraucht`, text: "Das Limit ist bald erreicht. Danach sind Premium-Aufträge gestoppt, bis du das Limit erhöhst." }];
  }
  return [];
}

/** Hinweise vor dem Bestätigen eines konkreten Auftrags: Was passiert mit dem Budget danach? */
export function projectedPremiumNotices(b: BudgetUsage, totalCents: number): Notice[] {
  if (b.hardCapCents === 0) return premiumBudgetNotices(b);
  const used = committedCents(b);
  const after = used + totalCents;
  if (after > b.hardCapCents) {
    return [{ id: "premium-over", level: "danger", title: "Über dem Premium-Limit", text: "Dieser Auftrag würde dein Monatslimit überschreiten und kann nicht gestartet werden." }];
  }
  if (after === b.hardCapCents) {
    return [{ id: "premium-after-100", level: "warning", title: "Danach ist das Premium-Budget aufgebraucht (100 %)", text: "Weitere Premium-Aufträge sind dann gestoppt, bis du das Limit erhöhst." }];
  }
  const pctAfter = percentOf(after, b.hardCapCents);
  if (pctAfter >= PREMIUM_WARN_PERCENT && percentOf(used, b.hardCapCents) < PREMIUM_WARN_PERCENT) {
    return [{ id: "premium-after-80", level: "warning", title: `Danach sind ${pctAfter} % des Premium-Budgets verbraucht`, text: "Das Limit ist dann bald erreicht." }];
  }
  return [];
}

/**
 * Hinweis, wenn eigene Keys nicht (mehr) weiterhelfen. Premium wird nur vorgeschlagen, nie automatisch genutzt.
 */
export function ownFallbackNotice(input: { hasRealKey: boolean; blocked: string | null; softCapReached: boolean; failed?: boolean }): Notice | null {
  if (input.blocked) {
    return { id: "own-blocked", level: "warning", title: "Dein Generierungs-Budget ist erreicht", text: `${input.blocked} Alternativ kannst du Premium nutzen. Das ist kostenpflichtig, läuft über ein eigenes Budget und startet nur nach deiner ausdrücklichen Bestätigung.` };
  }
  if (input.failed) {
    return { id: "own-failed", level: "warning", title: "Der Auftrag mit deinem KI-Account ist fehlgeschlagen", text: "Du kannst es erneut versuchen oder Premium wählen. Premium ist kostenpflichtig und startet nur nach deiner ausdrücklichen Bestätigung; es gibt keinen automatischen Wechsel." };
  }
  if (!input.hasRealKey) {
    return { id: "own-missing", level: "info", title: "Kein eigener KI-Key hinterlegt", text: "Ohne Key steht nur die kostenlose Sandbox (Platzhalter) bereit. Hinterlege einen Key unter „KI & Budgets“ oder nutze Premium (kostenpflichtig, mit ausdrücklicher Bestätigung)." };
  }
  if (input.softCapReached) {
    return { id: "own-soft", level: "info", title: "Soft-Cap deines Generierungs-Budgets erreicht", text: "Aufträge mit deinen Keys laufen noch bis zum Hard-Cap. Premium wäre eine kostenpflichtige Alternative mit eigenem Budget." };
  }
  return null;
}
