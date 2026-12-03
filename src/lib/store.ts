import * as seed from "./mock-data";
import type {
  AiKeyRef,
  Budget,
  GenerationJob,
  Post,
  SocialAccount,
  SubscriptionPlan,
} from "./types";

/**
 * Mock-Store für Bereiche, die noch keine Datenbank haben:
 * KI-Jobs, Budgets, KI-Keys, Social Accounts, Posts und Abo-Pläne.
 * Workspaces, Team, Quellen und Vorschläge liegen in SQLite (`src/server`).
 */
interface State {
  jobs: GenerationJob[];
  budgets: Budget[];
  aiKeys: AiKeyRef[];
  socialAccounts: SocialAccount[];
  posts: Post[];
  plans: SubscriptionPlan[];
}

const state: State = structuredClone({
  jobs: seed.jobs,
  budgets: seed.budgets,
  aiKeys: seed.aiKeys,
  socialAccounts: seed.socialAccounts,
  posts: seed.posts,
  plans: seed.plans,
});

export const store = {
  listJobs: () => state.jobs,
  listBudgets: () => state.budgets,
  listAiKeys: () => state.aiKeys,
  listSocialAccounts: () => state.socialAccounts,
  listPosts: () => state.posts,
  listPlans: () => state.plans,
  getCurrentPlan: () => state.plans.find((p) => p.id === "plan_3") ?? null,

  /** Soft-Cap erreicht -> Warnung; Hard-Cap erreicht -> Jobs stoppen. */
  budgetState(budget: Budget): "ok" | "soft" | "stopped" {
    if (budget.spentCents >= budget.hardCapCents) return "stopped";
    if (budget.spentCents >= budget.softCapCents) return "soft";
    return "ok";
  },
};
