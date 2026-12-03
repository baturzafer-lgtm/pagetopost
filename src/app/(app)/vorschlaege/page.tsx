import type { Metadata } from "next";
import Link from "next/link";
import { setSuggestionStatusAction } from "@/app/actions/content";
import { JobForm } from "@/components/job-forms";
import { Badge, Card, PageHeader } from "@/components/ui";
import { listJobOptions } from "@/server/jobs";
import { getPremiumInfo } from "@/server/premium/orders";
import { canEditContent, canEditWorkspace } from "@/server/permissions";
import { requireWorkspace } from "@/server/session";
import { listSources, listSuggestions } from "@/server/sources";
import { resolveStyle } from "@/server/import/suggest";

export const metadata: Metadata = { title: "Vorschläge" };

const kind = { text: "Text", image: "Bild", video: "Video" } as const;
const state = { open: ["Offen", "brand"], accepted: ["Übernommen", "green"], dismissed: ["Verworfen", "gray"] } as const;
const btn = "inline-flex min-h-10 items-center justify-center rounded-xl px-4 text-sm font-medium";

export default async function VorschlaegePage({ searchParams }: { searchParams: Promise<{ neu?: string; art?: string; hinweis?: string }> }) {
  const { workspace, role } = await requireWorkspace();
  const { neu, art, hinweis } = await searchParams;
  const all = listSuggestions(workspace.id);
  const filter = art === "text" || art === "image" || art === "video" ? art : null;
  const items = filter ? all.filter((s) => s.kind === filter) : all;
  const editable = canEditContent(role);
  const jobOptions = editable ? listJobOptions(workspace.id) : [];
  const premium = editable ? getPremiumInfo(workspace.id, role) : null;
  const source = listSources(workspace.id).find((s) => s.status === "ready");
  const style = source
    ? resolveStyle({ title: source.title, siteName: "", description: source.description, language: source.language, headings: source.headings, text: source.textExcerpt, images: source.images, linksFound: source.linksFound }, workspace.style)
    : null;

  return (
    <>
      <PageHeader title="Vorschläge" description="Post-Texte, Bild- und Videoideen aus deinen Quellen." />
      {neu && all.length > 0 && <p role="status" className="mb-4 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">Fertig: {all.length} Vorschläge aus deiner Homepage erstellt.</p>}
      {hinweis === "llm_failed" && <p role="status" className="mb-4 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">Die KI-Anfrage mit deinem Key hat nicht geklappt. Es wurden regelbasierte Vorschläge erstellt. Prüfe den Key unter „KI & Budgets“.</p>}
      {hinweis === "llm_budget" && <p role="status" className="mb-4 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">Das Generierungs-Budget ist aufgebraucht. Es wurden regelbasierte Vorschläge erstellt.</p>}
      <Card title="Stil" className="mb-4">
        <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
          <div><dt className="text-slate-500">Modus</dt><dd>{workspace.style.mode === "auto" ? "App entscheidet" : "Manuell"}</dd></div>
          <div><dt className="text-slate-500">Tonalität</dt><dd>{style?.tonalityLabel ?? "—"}</dd></div>
          <div><dt className="text-slate-500">Personen / Räume</dt><dd>{style ? `${style.people}; ${style.rooms}` : "—"}</dd></div>
        </dl>
        {canEditWorkspace(role) && <p className="mt-3 text-xs text-slate-500">Ändern unter <Link href="/settings" className="text-brand-700 underline">Einstellungen</Link>, danach in „Quellen“ neu einlesen. Ohne OpenAI-Key arbeitet die App regelbasiert; mit eigenem Key erzeugt ein LLM die Vorschläge.</p>}
      </Card>
      <nav aria-label="Filter" className="mb-4 flex flex-wrap gap-2 text-sm">
        {([[null, "Alle"], ["text", "Texte"], ["image", "Bilder"], ["video", "Videos"]] as const).map(([k, label]) => (
          <Link key={label} href={k ? `/vorschlaege?art=${k}` : "/vorschlaege"} className={`rounded-full px-3 py-1 ${filter === k ? "bg-brand-600 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200"}`}>{label}</Link>
        ))}
      </nav>
      {items.length === 0 && <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">Noch keine Vorschläge. <Link href="/quellen" className="text-brand-700 underline">Homepage importieren</Link>.</p>}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {items.map((s) => {
          const [label, tone] = state[s.status];
          return (
            <Card key={s.id}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2"><Badge tone="brand">{kind[s.kind]}</Badge><Badge tone={s.origin === "llm" ? "green" : "gray"}>{s.origin === "llm" ? "KI" : "Regeln"}</Badge></div>
                <Badge tone={tone}>{label}</Badge>
              </div>
              <h2 className="mt-3 font-semibold">{s.title}</h2>
              <p className="mt-1 whitespace-pre-line text-sm text-slate-600">{s.body}</p>
              {editable && (
                <div className="mt-4 flex gap-2">
                  {s.status === "open" ? (
                    <>
                      <form action={setSuggestionStatusAction.bind(null, s.id, "accepted")}><button type="submit" className={`${btn} bg-brand-600 text-white hover:bg-brand-700`}>Übernehmen</button></form>
                      <form action={setSuggestionStatusAction.bind(null, s.id, "dismissed")}><button type="submit" className={`${btn} border border-slate-300 bg-white text-slate-800 hover:bg-slate-50`}>Verwerfen</button></form>
                    </>
                  ) : (
                    <form action={setSuggestionStatusAction.bind(null, s.id, "open")}><button type="submit" className={`${btn} border border-slate-300 bg-white text-slate-800 hover:bg-slate-50`}>Wieder öffnen</button></form>
                  )}
                </div>
              )}
              {editable && <p className="mt-3"><Link href={`/pipeline?vorschlag=${s.id}`} className="text-sm font-medium text-brand-700 underline">Als Beitrag verwenden</Link></p>}
              {editable && (
                <details className="mt-3 border-t border-slate-100 pt-3">
                  <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium text-brand-700">Medien erzeugen</summary>
                  <div className="mt-2"><JobForm suggestionId={s.id} defaultKind={s.kind === "video" ? "video" : "image"} options={jobOptions} premium={premium} /></div>
                </details>
              )}
            </Card>
          );
        })}
      </div>
    </>
  );
}
