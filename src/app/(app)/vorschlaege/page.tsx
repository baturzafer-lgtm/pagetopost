import type { Metadata } from "next";
import Link from "next/link";
import { setSuggestionStatusAction } from "@/app/actions/content";
import { JobForm } from "@/components/job-forms";
import { StepHint } from "@/components/steps";
import { Badge, Card, PageHeader } from "@/components/ui";
import { listJobOptions } from "@/server/jobs";
import { canEditContent, canEditWorkspace } from "@/server/permissions";
import { getPremiumInfo } from "@/server/premium/orders";
import { requireWorkspace } from "@/server/session";
import { listSources, listSuggestions } from "@/server/sources";
import { resolveStyle } from "@/server/import/suggest";

export const metadata: Metadata = { title: "Ideen" };

const kind = { text: "Text-Beitrag", image: "Bild-Idee", video: "Video-Idee" } as const;
const btn = "inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-sm font-medium";
const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

type Search = { neu?: string; art?: string; hinweis?: string; quelle?: string; ausgeblendet?: string };

export default async function VorschlaegePage({ searchParams }: { searchParams: Promise<Search> }) {
  const { workspace, role } = await requireWorkspace();
  const { neu, art, hinweis, quelle, ausgeblendet } = await searchParams;
  const sources = listSources(workspace.id);
  const all = listSuggestions(workspace.id);
  const filter = art === "text" || art === "image" || art === "video" ? art : null;
  const sourceId = sources.some((s) => s.id === quelle) ? quelle! : null;
  const showHidden = ausgeblendet === "1";
  const hiddenCount = all.filter((s) => s.status === "dismissed").length;
  const items = all.filter((s) => (showHidden ? s.status === "dismissed" : s.status !== "dismissed") && (!filter || s.kind === filter) && (!sourceId || s.sourceId === sourceId));
  const editable = canEditContent(role);
  const jobOptions = editable ? listJobOptions(workspace.id) : [];
  const premium = editable ? getPremiumInfo(workspace.id, role) : null;
  const source = sources.find((s) => s.status === "ready");
  const style = source
    ? resolveStyle({ title: source.title, siteName: "", description: source.description, language: source.language, headings: source.headings, text: source.textExcerpt, images: source.images, linksFound: source.linksFound }, workspace.style)
    : null;
  const query = (o: Partial<Search>) => {
    const p = new URLSearchParams();
    const m = { art: filter ?? undefined, quelle: sourceId ?? undefined, ausgeblendet: showHidden ? "1" : undefined, ...o };
    for (const [k, v] of Object.entries(m)) if (v) p.set(k, v);
    return `/vorschlaege${p.size ? `?${p}` : ""}`;
  };

  return (
    <>
      <PageHeader title="Ideen" description="Das sind Ideen für Beiträge, passend zu deiner Website." />
      <StepHint step={2} text="Such dir eine Idee aus und tippe auf „Bild oder Video erzeugen“. Oder poste nur den Text." />
      {neu && all.length > 0 && <p role="status" className="mb-4 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">Fertig! Wir haben {all.length} Ideen für dich gefunden.</p>}
      {hinweis === "llm_failed" && <p role="status" className="mb-4 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">Mit deinem KI-Key hat es nicht geklappt. Wir haben stattdessen Standard-Ideen gemacht. Prüfe den Key unter „KI &amp; Kosten“.</p>}
      {hinweis === "llm_budget" && <p role="status" className="mb-4 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">Dein KI-Limit ist erreicht. Wir haben deshalb Standard-Ideen gemacht.</p>}

      {sources.length > 1 && (
        <nav aria-label="Website wählen" className="mb-3 flex flex-wrap gap-2 text-sm">
          {[{ id: null as string | null, label: "Alle Websites" }, ...sources.map((s) => ({ id: s.id as string | null, label: hostOf(s.url) }))].map((o) => (
            <Link key={o.label} href={query({ quelle: o.id ?? undefined })} className={`inline-flex min-h-10 items-center rounded-full px-4 ${sourceId === o.id ? "bg-brand-600 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200"}`}>{o.label}</Link>
          ))}
        </nav>
      )}
      <nav aria-label="Art wählen" className="mb-4 flex flex-wrap gap-2 text-sm">
        {([[null, "Alle"], ["text", "Texte"], ["image", "Bilder"], ["video", "Videos"]] as const).map(([k, label]) => (
          <Link key={label} href={query({ art: k ?? undefined })} className={`inline-flex min-h-10 items-center rounded-full px-4 ${filter === k ? "bg-brand-600 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200"}`}>{label}</Link>
        ))}
      </nav>

      {items.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center">
          <p className="text-sm text-slate-600">{showHidden ? "Du hast keine Ideen ausgeblendet." : all.length === 0 ? "Noch keine Ideen. Lies zuerst deine Website." : "Keine Ideen für diese Auswahl."}</p>
          <Link href={all.length === 0 ? "/quellen" : query({ art: undefined, quelle: undefined, ausgeblendet: undefined })} className={`${btn} mt-3 min-h-12 bg-brand-600 px-6 text-base font-semibold text-white hover:bg-brand-700`}>{all.length === 0 ? "Website eingeben" : "Alle Ideen zeigen"}</Link>
        </div>
      )}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {items.map((s) => {
          const from = sources.find((x) => x.id === s.sourceId);
          return (
            <Card key={s.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge tone="brand">{kind[s.kind]}</Badge>
                {sources.length > 1 && from && <span className="truncate text-xs text-slate-500">{hostOf(from.url)}</span>}
              </div>
              <h2 className="mt-3 font-semibold">{s.title}</h2>
              <p className="mt-1 whitespace-pre-line text-sm text-slate-600">{s.body}</p>
              {editable && (
                <details className="mt-4 rounded-xl border border-brand-200 bg-brand-50/40 p-1">
                  <summary className="flex min-h-12 cursor-pointer items-center justify-center rounded-lg bg-brand-600 px-4 text-base font-semibold text-white hover:bg-brand-700">Bild oder Video erzeugen</summary>
                  <div className="p-3"><JobForm suggestionId={s.id} defaultKind={s.kind === "video" ? "video" : "image"} options={jobOptions} premium={premium} /></div>
                </details>
              )}
              {editable && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Link href={`/pipeline?vorschlag=${s.id}`} className={`${btn} border border-slate-300 bg-white text-slate-800 hover:bg-slate-50`}>Nur Text posten</Link>
                  <form action={setSuggestionStatusAction.bind(null, s.id, s.status === "dismissed" ? "open" : "dismissed")}>
                    <button type="submit" className={`${btn} text-slate-600 hover:bg-slate-100`}>{s.status === "dismissed" ? "Wieder einblenden" : "Ausblenden"}</button>
                  </form>
                </div>
              )}
            </Card>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {hiddenCount > 0 && <Link href={query({ ausgeblendet: showHidden ? undefined : "1" })} className="text-brand-700 underline">{showHidden ? "Zurück zu den Ideen" : `Ausgeblendete Ideen ansehen (${hiddenCount})`}</Link>}
      </div>

      <details className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 text-sm">
        <summary className="min-h-9 cursor-pointer font-medium text-slate-800">So schreiben wir (Schreibstil)</summary>
        <dl className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <div><dt className="text-slate-500">Ton</dt><dd>{style?.tonalityLabel ?? "—"}</dd></div>
          <div><dt className="text-slate-500">Personen und Räume</dt><dd>{style ? `${style.people}; ${style.rooms}` : "—"}</dd></div>
          <div><dt className="text-slate-500">Wer entscheidet?</dt><dd>{workspace.style.mode === "auto" ? "Wir erkennen es an deiner Website" : "Du hast es selbst festgelegt"}</dd></div>
        </dl>
        {canEditWorkspace(role) && <p className="mt-3 text-xs text-slate-500">Ändern kannst du das unter <Link href="/settings" className="text-brand-700 underline">Einstellungen</Link>. Danach die Website unter „Meine Website“ neu lesen.</p>}
      </details>
    </>
  );
}
