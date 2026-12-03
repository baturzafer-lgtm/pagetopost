import type { Metadata } from "next";
import { deleteSourceAction, reimportSourceAction } from "@/app/actions/content";
import { ImportForm } from "@/components/forms";
import Link from "next/link";
import { StepHint } from "@/components/steps";
import { Badge, Card, PageHeader } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { canEditContent } from "@/server/permissions";
import { requireWorkspace } from "@/server/session";
import { listSources, listSuggestions } from "@/server/sources";

export const metadata: Metadata = { title: "Meine Website" };

const status = { pending: ["Wartet", "gray"], crawling: ["Wird gelesen…", "amber"], ready: ["Bereit", "green"], error: ["Fehler", "red"] } as const;
const smallBtn = "inline-flex min-h-9 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50";

export default async function QuellenPage() {
  const { workspace, role } = await requireWorkspace();
  const sources = listSources(workspace.id);
  const suggestions = listSuggestions(workspace.id);
  const editable = canEditContent(role);
  return (
    <>
      <PageHeader title="Meine Website" description="Wir lesen die Seite und machen daraus Ideen. Du kannst auch die Websites deiner Kunden hinzufügen." />
      <StepHint step={1} text="Gib die Adresse deiner Website ein und tippe auf „Website lesen“. Das dauert wenige Sekunden." />
      {editable && <Card className="mb-4"><ImportForm /></Card>}
      {sources.length === 0 && <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">Noch keine Website. Gib oben die Adresse ein, zum Beispiel www.deine-seite.at.</p>}
      <div className="grid grid-cols-1 gap-3">
        {sources.map((s) => {
          const [label, tone] = status[s.status];
          const count = suggestions.filter((x) => x.sourceId === s.id).length;
          return (
            <Card key={s.id}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="truncate font-semibold">{s.title}</h2>
                  <p className="truncate text-sm text-slate-500">{s.url}</p>
                </div>
                <Badge tone={tone}>{label}</Badge>
              </div>
              {s.description && <p className="mt-2 text-sm text-slate-600">{s.description}</p>}
              {s.errorMessage && <p role="alert" className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{s.errorMessage}</p>}
              {s.status === "ready" && s.images.length > 0 && (
                <ul className="mt-3 flex gap-2 overflow-x-auto" aria-label="Gefundene Bilder">
                  {s.images.slice(0, 6).map((src) => (
                    // eslint-disable-next-line @next/next/no-img-element -- externe, unbekannte Hosts
                    <li key={src}><img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-16 shrink-0 rounded-lg bg-slate-100 object-cover" /></li>
                  ))}
                </ul>
              )}
              <p className="mt-3 text-xs text-slate-600">{count} Ideen · {s.images.length} Bilder gefunden · Zuletzt gelesen: {formatDate(s.lastCrawledAt)}</p>
              {s.status === "ready" && count > 0 && <Link href={`/vorschlaege?quelle=${s.id}`} className="mt-3 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-brand-600 px-6 text-base font-semibold text-white hover:bg-brand-700 sm:w-auto">Weiter: Ideen ansehen →</Link>}
              {editable && (
                <div className="mt-3 flex gap-2">
                  <form action={reimportSourceAction.bind(null, s.id)}><button type="submit" className={smallBtn}>Neu lesen</button></form>
                  <form action={deleteSourceAction.bind(null, s.id)}><button type="submit" className={`${smallBtn} text-rose-700`}>Entfernen</button></form>
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </>
  );
}
