import * as seed from "./mock-data";
import type { SubscriptionPlan } from "./types";

/**
 * Mock-Store für Bereiche, die noch keine Datenbank haben: Abo-Pläne.
 * Alles andere (Workspaces, Team, Quellen, Vorschläge, KI-Keys, Jobs, Budgets) liegt in SQLite (`src/server`).
 */
interface State {
  plans: SubscriptionPlan[];
}

const state: State = structuredClone({ plans: seed.plans });

export const store = {
  listPlans: () => state.plans,
  getCurrentPlan: () => state.plans.find((p) => p.id === "plan_3") ?? null,
};
