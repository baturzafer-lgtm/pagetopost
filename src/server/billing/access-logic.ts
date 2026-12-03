export type SubStatus = "active" | "past_due" | "canceled" | "incomplete";

export interface SubscriptionState {
  status: SubStatus;
  planMonths: number | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  source: "stripe" | "dev";
}

export type AccessReason = "trial" | "trial_expired" | "subscription" | "past_due" | "ending" | "canceled" | "incomplete";

export interface Access {
  /** full = alles erlaubt; readonly = Lesen sowie Löschen/Trennen, aber nichts Neues erzeugen oder veröffentlichen. */
  level: "full" | "readonly";
  reason: AccessReason;
  message: string;
  /** Hinweis, der trotz vollem Zugriff gezeigt werden soll (Testende naht, Zahlung offen, Kündigung vorgemerkt). */
  warning: string | null;
  trialEndsAt: string | null;
  periodEnd: string | null;
  daysLeft: number | null;
}

const DAY = 86_400_000;
/** Kulanz nach Periodenende, falls das Stripe-Event verspätet eintrifft. */
export const GRACE_MS = 3 * DAY;
const WARN_DAYS = 3;

/** Reine Funktion: aus Abo-Zeile (oder keiner) und Workspace-Alter wird die Berechtigung. */
export function computeAccess(input: { subscription: SubscriptionState | null; workspaceCreatedAt: string; trialDays: number; now: Date }): Access {
  const { subscription: s, now } = input;
  const base = { trialEndsAt: null as string | null, periodEnd: s?.currentPeriodEnd ?? null, daysLeft: null as number | null, warning: null as string | null };

  if (!s) {
    const end = new Date(new Date(input.workspaceCreatedAt).getTime() + input.trialDays * DAY);
    const daysLeft = Math.ceil((end.getTime() - now.getTime()) / DAY);
    if (now < end) {
      return {
        ...base, level: "full", reason: "trial", trialEndsAt: end.toISOString(), daysLeft,
        message: `Testzeitraum: noch ${daysLeft} ${daysLeft === 1 ? "Tag" : "Tage"}`,
        warning: daysLeft <= WARN_DAYS ? `Dein Testzeitraum endet in ${daysLeft} ${daysLeft === 1 ? "Tag" : "Tagen"}. Wähle ein Abo, damit nichts pausiert.` : null,
      };
    }
    return { ...base, level: "readonly", reason: "trial_expired", trialEndsAt: end.toISOString(), message: "Testzeitraum abgelaufen: Der Workspace ist schreibgeschützt.", warning: null };
  }

  const end = s.currentPeriodEnd ? new Date(s.currentPeriodEnd) : null;
  const daysLeft = end ? Math.ceil((end.getTime() - now.getTime()) / DAY) : null;
  const withinPeriod = !end || now.getTime() <= end.getTime() + GRACE_MS;

  switch (s.status) {
    case "active":
      if (!withinPeriod) return { ...base, level: "readonly", reason: "canceled", daysLeft, message: "Das Abo ist abgelaufen: Der Workspace ist schreibgeschützt." , warning: null };
      if (s.cancelAtPeriodEnd) return { ...base, level: "full", reason: "ending", daysLeft, message: "Abo gekündigt, läuft bis zum Periodenende", warning: "Dein Abo ist gekündigt und läuft zum Periodenende aus." };
      return { ...base, level: "full", reason: "subscription", daysLeft, message: "Abo aktiv", warning: null };
    case "past_due":
      return withinPeriod
        ? { ...base, level: "full", reason: "past_due", daysLeft, message: "Zahlung offen", warning: "Die letzte Zahlung ist fehlgeschlagen. Bitte aktualisiere deine Zahlungsmethode im Kundenportal." }
        : { ...base, level: "readonly", reason: "past_due", daysLeft, message: "Zahlung offen: Der Workspace ist schreibgeschützt.", warning: null };
    case "incomplete":
      return { ...base, level: "readonly", reason: "incomplete", daysLeft, message: "Die Zahlung wurde noch nicht abgeschlossen.", warning: null };
    case "canceled":
      return { ...base, level: "readonly", reason: "canceled", daysLeft, message: "Kein aktives Abo: Der Workspace ist schreibgeschützt.", warning: null };
  }
}
