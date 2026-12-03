import { and, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ensureAccess } from "./billing/subscription";
import type { ContentSuggestion, SiteSource, Workspace } from "@/lib/types";
import { extractPage } from "./import/extract";
import { fetchPublicHtml, ImportError, parseImportUrl } from "./import/ssrf";
import { getAdapter } from "./ai";
import { getPlainKey } from "./ai-keys";
import { getBudget, recordUsage } from "./budget";
import { checkSpend } from "./budget-logic";
import { generateSuggestions, type LlmClient } from "./import/suggest";
import type { Result } from "./workspaces";

const { siteSources, contentSuggestions } = schema;
const MAX_SOURCES = 10;
/** Vorab-Schätzung eines LLM-Aufrufs für die Budget-Prüfung (Cent). */
export const LLM_ESTIMATE_CENTS = 3;

/** Hinweis nach dem Import, wird als Code an die Vorschläge-Seite gereicht. */
export type ImportNote = "llm_failed" | "llm_budget";
export interface ImportOutcome {
  source: SiteSource;
  note: ImportNote | null;
}

/** OpenAI-Client mit Kunden-Key, solange das Generierungs-Budget reicht. Zählt die tatsächlichen Kosten mit. */
function resolveLlm(workspaceId: string): { client: LlmClient | null; budgetBlocked: boolean; spent: () => number } {
  let spentCents = 0;
  const none = { client: null, budgetBlocked: false, spent: () => spentCents };
  const key = getPlainKey(workspaceId, "openai");
  if (!key) return none;
  if (!checkSpend(getBudget(workspaceId, "generation"), LLM_ESTIMATE_CENTS).allowed) return { ...none, budgetBlocked: true };
  const adapter = getAdapter("openai");
  return {
    ...none,
    client: {
      generate: async (req) => {
        const res = await adapter.generateText!(key, req);
        spentCents += res.costCents;
        return res;
      },
    },
  };
}

type SourceRow = typeof siteSources.$inferSelect;
const toSource = (r: SourceRow): SiteSource => ({
  id: r.id, workspaceId: r.workspaceId, url: r.url, title: r.title, description: r.description, language: r.language,
  textExcerpt: r.textExcerpt, headings: r.headings, images: r.images, linksFound: r.linksFound, status: r.status,
  errorMessage: r.errorMessage, lastCrawledAt: r.lastCrawledAt,
});

export const listSources = (workspaceId: string): SiteSource[] =>
  getDb().select().from(siteSources).where(eq(siteSources.workspaceId, workspaceId)).orderBy(desc(siteSources.createdAt)).all().map(toSource);

export const listSuggestions = (workspaceId: string): ContentSuggestion[] =>
  getDb().select().from(contentSuggestions).where(eq(contentSuggestions.workspaceId, workspaceId)).orderBy(desc(contentSuggestions.createdAt)).all();

function getSourceRow(workspaceId: string, sourceId: string) {
  return getDb().select().from(siteSources).where(and(eq(siteSources.id, sourceId), eq(siteSources.workspaceId, workspaceId))).get();
}

/** Liest die Seite, speichert das Ergebnis und erzeugt Vorschläge. Fehler landen als Status „error“ an der Quelle. */
async function runImport(workspace: Workspace, source: SourceRow): Promise<ImportOutcome> {
  const db = getDb();
  let note: ImportNote | null = null;
  db.update(siteSources).set({ status: "crawling", errorMessage: null }).where(eq(siteSources.id, source.id)).run();
  try {
    const { html, finalUrl } = await fetchPublicHtml(source.url);
    const page = extractPage(html, finalUrl);
    const now = new Date().toISOString();
    db.update(siteSources)
      .set({
        title: page.title, description: page.description, language: page.language, textExcerpt: page.text.slice(0, 3000),
        headings: page.headings, images: page.images, linksFound: page.linksFound, status: "ready", errorMessage: null, lastCrawledAt: now,
      })
      .where(eq(siteSources.id, source.id))
      .run();

    const llm = resolveLlm(workspace.id);
    let generated;
    try {
      generated = await generateSuggestions(page, finalUrl, workspace.style, { llm: llm.client });
    } finally {
      if (llm.spent() > 0) recordUsage(db, { workspaceId: workspace.id, scope: "generation", costCents: llm.spent(), note: "openai text (Vorschläge)" });
    }
    const { suggestions, origin } = generated;
    note = llm.budgetBlocked ? "llm_budget" : generated.llmFailed ? "llm_failed" : null;
    db.transaction((tx) => {
      const existing = tx.select().from(contentSuggestions).where(eq(contentSuggestions.sourceId, source.id)).all();
      tx.delete(contentSuggestions).where(and(eq(contentSuggestions.sourceId, source.id), eq(contentSuggestions.status, "open"))).run();
      const kept = new Set(existing.filter((s) => s.status !== "open").map((s) => s.title));
      for (const s of suggestions.filter((s) => !kept.has(s.title))) {
        tx.insert(contentSuggestions)
          .values({ id: crypto.randomUUID(), workspaceId: workspace.id, sourceId: source.id, ...s, status: "open", origin, createdAt: now })
          .run();
      }
    });
  } catch (e) {
    const message = e instanceof ImportError ? e.message : "Die Seite konnte nicht verarbeitet werden.";
    if (!(e instanceof ImportError)) console.error("Import fehlgeschlagen", e);
    db.update(siteSources).set({ status: "error", errorMessage: message }).where(eq(siteSources.id, source.id)).run();
  }
  return { source: toSource(getSourceRow(workspace.id, source.id)!), note };
}

export async function importSource(workspace: Workspace, urlInput: string): Promise<Result<ImportOutcome>> {
  const access = ensureAccess(workspace.id);
  if (!access.ok) return access;
  let url: string;
  try {
    url = parseImportUrl(urlInput).toString();
  } catch (e) {
    return { ok: false, error: e instanceof ImportError ? e.message : "Ungültige Adresse." };
  }
  const db = getDb();
  const existing = db.select().from(siteSources).where(and(eq(siteSources.workspaceId, workspace.id), eq(siteSources.url, url))).get();
  let row = existing;
  if (!row) {
    if (listSources(workspace.id).length >= MAX_SOURCES) return { ok: false, error: `Mehr als ${MAX_SOURCES} Websites sind nicht möglich. Entferne zuerst eine.` };
    row = { id: crypto.randomUUID(), workspaceId: workspace.id, url, title: url, description: "", language: "", textExcerpt: "", headings: [], images: [], linksFound: 0, status: "pending", errorMessage: null, lastCrawledAt: null, createdAt: new Date().toISOString() };
    db.insert(siteSources).values(row).run();
  }
  const outcome = await runImport(workspace, row);
  return outcome.source.status === "error" ? { ok: false, error: outcome.source.errorMessage ?? "Import fehlgeschlagen." } : { ok: true, value: outcome };
}

export async function reimportSource(workspace: Workspace, sourceId: string): Promise<Result<ImportOutcome>> {
  const access = ensureAccess(workspace.id);
  if (!access.ok) return access;
  const row = getSourceRow(workspace.id, sourceId);
  if (!row) return { ok: false, error: "Quelle nicht gefunden." };
  const outcome = await runImport(workspace, row);
  return outcome.source.status === "error" ? { ok: false, error: outcome.source.errorMessage ?? "Import fehlgeschlagen." } : { ok: true, value: outcome };
}

export function deleteSource(workspaceId: string, sourceId: string) {
  getDb().delete(siteSources).where(and(eq(siteSources.id, sourceId), eq(siteSources.workspaceId, workspaceId))).run();
}

export function setSuggestionStatus(workspaceId: string, id: string, status: ContentSuggestion["status"]) {
  getDb().update(contentSuggestions).set({ status }).where(and(eq(contentSuggestions.id, id), eq(contentSuggestions.workspaceId, workspaceId))).run();
}
