import { and, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { ContentSuggestion, SiteSource, Workspace } from "@/lib/types";
import { extractPage } from "./import/extract";
import { fetchPublicHtml, ImportError, parseImportUrl } from "./import/ssrf";
import { generateSuggestions } from "./import/suggest";
import type { Result } from "./workspaces";

const { siteSources, contentSuggestions } = schema;
const MAX_SOURCES = 10;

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
async function runImport(workspace: Workspace, source: SourceRow): Promise<SiteSource> {
  const db = getDb();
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

    const { suggestions, origin } = await generateSuggestions(page, finalUrl, workspace.style);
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
  return toSource(getSourceRow(workspace.id, source.id)!);
}

export async function importSource(workspace: Workspace, urlInput: string): Promise<Result<SiteSource>> {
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
    if (listSources(workspace.id).length >= MAX_SOURCES) return { ok: false, error: `Mehr als ${MAX_SOURCES} Quellen sind im MVP nicht möglich.` };
    row = { id: crypto.randomUUID(), workspaceId: workspace.id, url, title: url, description: "", language: "", textExcerpt: "", headings: [], images: [], linksFound: 0, status: "pending", errorMessage: null, lastCrawledAt: null, createdAt: new Date().toISOString() };
    db.insert(siteSources).values(row).run();
  }
  const source = await runImport(workspace, row);
  return source.status === "error" ? { ok: false, error: source.errorMessage ?? "Import fehlgeschlagen." } : { ok: true, value: source };
}

export async function reimportSource(workspace: Workspace, sourceId: string): Promise<Result<SiteSource>> {
  const row = getSourceRow(workspace.id, sourceId);
  if (!row) return { ok: false, error: "Quelle nicht gefunden." };
  const source = await runImport(workspace, row);
  return source.status === "error" ? { ok: false, error: source.errorMessage ?? "Import fehlgeschlagen." } : { ok: true, value: source };
}

export function deleteSource(workspaceId: string, sourceId: string) {
  getDb().delete(siteSources).where(and(eq(siteSources.id, sourceId), eq(siteSources.workspaceId, workspaceId))).run();
}

export function setSuggestionStatus(workspaceId: string, id: string, status: ContentSuggestion["status"]) {
  getDb().update(contentSuggestions).set({ status }).where(and(eq(contentSuggestions.id, id), eq(contentSuggestions.workspaceId, workspaceId))).run();
}
