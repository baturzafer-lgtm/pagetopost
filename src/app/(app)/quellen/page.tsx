import type { Metadata } from "next";
import { deleteSourceAction, reimportSourceAction } from "@/app/actions/content";
import { ImportForm } from "@/components/forms";
import { Badge, Card, PageHeader } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { canEditContent } from "@/server/permissions";
import { requireWorkspace } from "@/server/session";
import { listSources, listSuggestions } from "@/server/sources";

export const metadata: Metadata = { title: "Quellen" };

const status = { pending: ["Wartet", "gray"], crawling: ["Wird gelesen…", "amber"], ready: ["Bereit", "green"], error: ["Fehler", "red"] } as const;
const smallBtn = "inline-flex min-h-9 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50";

export default async function QuellenPage() {
  const { workspace, role } = await requireWorkspace();
  const sources = listSources(workspace.id);
  const suggestions = listSuggestions(workspace.id);
  const editable = canEditContent(role);
  return (
    <>
      <PageHeader title="Quellen" description="Homepages, aus denen PageToPost Inhalte für deine Posts liest. Es werden nur öffentliche http/https-Seiten abgerufen." />
      {editable && <Card className="mb-4"><ImportForm /></Card>}
      {sources.length === 0 && <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">Noch keine Quelle. Gib oben eine Homepage-Adresse ein.</p>}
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
              <p className="mt-3 text-xs text-slate-600">{s.headings.length} Überschriften · {s.images.length} Bilder · {s.linksFound} interne Links · {count} Vorschläge · Zuletzt: {formatDate(s.lastCrawledAt)}</p>
              {editable && (
                <div className="mt-3 flex gap-2">
                  <form action={reimportSourceAction.bind(null, s.id)}><button type="submit" className={smallBtn}>Neu einlesen</button></form>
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
