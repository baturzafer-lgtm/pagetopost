import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema, type Db } from "@/db";
import type { Budget, Role } from "@/lib/types";
import { DEFAULT_CAPS, periodOf, validateCaps } from "./budget-logic";
import { canEditWorkspace } from "./permissions";
import type { Result } from "./workspaces";

const { budgets, usageEntries, generationJobs } = schema;

export type DbLike = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];
type Scope = Budget["scope"];
const SCOPES: Scope[] = ["generation", "ads", "premium"];

function ensureBudgets(db: DbLike, workspaceId: string) {
  for (const scope of SCOPES) {
    db.insert(budgets)
      .values({ id: crypto.randomUUID(), workspaceId, scope, ...DEFAULT_CAPS[scope] })
      .onConflictDoNothing()
      .run();
  }
}

export function getBudgets(workspaceId: string, now = new Date(), db: DbLike = getDb()): Budget[] {
  ensureBudgets(db, workspaceId);
  const period = periodOf(now);
  const rows = db.select().from(budgets).where(eq(budgets.workspaceId, workspaceId)).all();
  const spent = db
    .select({ scope: usageEntries.scope, total: sql<number>`coalesce(sum(${usageEntries.costCents}), 0)` })
    .from(usageEntries)
    .where(and(eq(usageEntries.workspaceId, workspaceId), eq(usageEntries.period, period)))
    .groupBy(usageEntries.scope)
    .all();
  const reservedRows = db
    .select({ premium: sql<number>`${generationJobs.provider} = 'premium'`, total: sql<number>`coalesce(sum(${generationJobs.estimatedCents}), 0)` })
    .from(generationJobs)
    .where(and(eq(generationJobs.workspaceId, workspaceId), inArray(generationJobs.status, ["queued", "running"])))
    .groupBy(sql`${generationJobs.provider} = 'premium'`)
    .all();
  const reservedFor = (premium: boolean) => reservedRows.find((r) => !!r.premium === premium)?.total ?? 0;
  return SCOPES.map((scope) => {
    const row = rows.find((r) => r.scope === scope)!;
    return {
      scope,
      period,
      softCapCents: row.softCapCents,
      hardCapCents: row.hardCapCents,
      spentCents: spent.find((s) => s.scope === scope)?.total ?? 0,
      reservedCents: scope === "generation" ? reservedFor(false) : scope === "premium" ? reservedFor(true) : 0,
    };
  });
}

export const getBudget = (workspaceId: string, scope: Scope, now = new Date(), db: DbLike = getDb()) =>
  getBudgets(workspaceId, now, db).find((b) => b.scope === scope)!;

export function setBudgetCaps(role: Role, workspaceId: string, scope: Scope, softCapCents: number, hardCapCents: number): Result {
  if (!canEditWorkspace(role)) return { ok: false, error: "Nur Inhaber:in und Admins können Budgets ändern." };
  const invalid = validateCaps(softCapCents, hardCapCents);
  if (invalid) return { ok: false, error: invalid };
  const db = getDb();
  ensureBudgets(db, workspaceId);
  db.update(budgets).set({ softCapCents, hardCapCents }).where(and(eq(budgets.workspaceId, workspaceId), eq(budgets.scope, scope))).run();
  return { ok: true };
}

export function recordUsage(
  db: DbLike,
  entry: { workspaceId: string; scope: Scope; costCents: number; jobId?: string | null; note: string },
  now = new Date(),
) {
  db.insert(usageEntries)
    .values({
      id: crypto.randomUUID(),
      workspaceId: entry.workspaceId,
      scope: entry.scope,
      period: periodOf(now),
      costCents: entry.costCents,
      jobId: entry.jobId ?? null,
      note: entry.note,
      createdAt: now.toISOString(),
    })
    .run();
}
