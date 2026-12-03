import * as seed from "./mock-data";
import type { Post, SocialAccount, SubscriptionPlan } from "./types";

/**
 * Mock-Store für Bereiche, die noch keine Datenbank haben: Social Accounts, Posts und Abo-Pläne.
 * Alles andere (Workspaces, Team, Quellen, Vorschläge, KI-Keys, Jobs, Budgets) liegt in SQLite (`src/server`).
 */
interface State {
  socialAccounts: SocialAccount[];
  posts: Post[];
  plans: SubscriptionPlan[];
}

const state: State = structuredClone({ socialAccounts: seed.socialAccounts, posts: seed.posts, plans: seed.plans });

export const store = {
  listSocialAccounts: () => state.socialAccounts,
  listPosts: () => state.posts,
  listPlans: () => state.plans,
  getCurrentPlan: () => state.plans.find((p) => p.id === "plan_3") ?? null,
};
