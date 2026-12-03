import { and, count, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { nextStep, type NextStep, type ProgressFacts } from "@/lib/progress";
import { listPostableAssets } from "./posts";

const { siteSources, contentSuggestions, generationJobs, socialAccounts, posts } = schema;

export function getProgressFacts(workspaceId: string): ProgressFacts {
  const db = getDb();
  const total = (r: { n: number } | undefined) => r?.n ?? 0;
  const jobs = (statuses: ("queued" | "running")[]) =>
    total(db.select({ n: count() }).from(generationJobs).where(and(eq(generationJobs.workspaceId, workspaceId), inArray(generationJobs.status, statuses))).get());
  const postsIn = (statuses: (typeof posts.$inferSelect.status)[]) =>
    total(db.select({ n: count() }).from(posts).where(and(eq(posts.workspaceId, workspaceId), inArray(posts.status, statuses))).get());
  const latest = listPostableAssets(workspaceId, 1)[0];
  return {
    readySources: total(db.select({ n: count() }).from(siteSources).where(and(eq(siteSources.workspaceId, workspaceId), eq(siteSources.status, "ready"))).get()),
    suggestions: total(db.select({ n: count() }).from(contentSuggestions).where(and(eq(contentSuggestions.workspaceId, workspaceId), eq(contentSuggestions.status, "open"))).get()),
    runningJobs: jobs(["queued", "running"]),
    doneMedia: latest ? 1 : 0,
    channels: total(db.select({ n: count() }).from(socialAccounts).where(and(eq(socialAccounts.workspaceId, workspaceId), eq(socialAccounts.status, "connected"))).get()),
    openPosts: postsIn(["draft", "in_review", "approved", "scheduled", "posting"]),
    failedPosts: postsIn(["failed"]),
    postedPosts: postsIn(["posted"]),
    firstMediumId: latest?.id ?? null,
  };
}

export const getNextStep = (workspaceId: string): NextStep => nextStep(getProgressFacts(workspaceId));
