import * as seed from "./mock-data";
import type {
  AiKeyRef,
  Budget,
  ContentSuggestion,
  GenerationJob,
  Member,
  Post,
  SiteSource,
  SocialAccount,
  SubscriptionPlan,
  Workspace,
} from "./types";

/**
 * Prozessinterner Mock-Store. Spiegelt die API, die später eine echte
 * Datenbank-Schicht (z. B. Postgres + ORM) bereitstellen soll.
 */
interface State {
  workspace: Workspace;
  members: Member[];
  sources: SiteSource[];
  suggestions: ContentSuggestion[];
  jobs: GenerationJob[];
  budgets: Budget[];
  aiKeys: AiKeyRef[];
  socialAccounts: SocialAccount[];
  posts: Post[];
  plans: SubscriptionPlan[];
}

const state: State = structuredClone({
  workspace: seed.workspace,
  members: seed.members,
  sources: seed.sources,
  suggestions: seed.suggestions,
  jobs: seed.jobs,
  budgets: seed.budgets,
  aiKeys: seed.aiKeys,
  socialAccounts: seed.socialAccounts,
  posts: seed.posts,
  plans: seed.plans,
});

export const store = {
  getWorkspace: () => state.workspace,
  listMembers: () => state.members,
  listSources: () => state.sources,
  listSuggestions: () => state.suggestions,
  listJobs: () => state.jobs,
  listBudgets: () => state.budgets,
  listAiKeys: () => state.aiKeys,
  listSocialAccounts: () => state.socialAccounts,
  listPosts: () => state.posts,
  listPlans: () => state.plans,
  getCurrentPlan: () =>
    state.plans.find((p) => p.id === state.workspace.subscriptionPlanId) ?? null,

  addSource(url: string): SiteSource {
    const source: SiteSource = {
      id: `src_${state.sources.length + 1}`,
      workspaceId: state.workspace.id,
      url,
      title: url,
      status: "pending",
      lastCrawledAt: null,
      pagesFound: 0,
      imagesFound: 0,
    };
    state.sources.push(source);
    return source;
  },

  /** Soft-Cap erreicht -> Warnung; Hard-Cap erreicht -> Jobs stoppen. */
  budgetState(budget: Budget): "ok" | "soft" | "stopped" {
    if (budget.spentCents >= budget.hardCapCents) return "stopped";
    if (budget.spentCents >= budget.softCapCents) return "soft";
    return "ok";
  },
};
