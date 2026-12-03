import type { Metadata } from "next";
import Link from "next/link";
import { AutoRefresh } from "@/components/job-forms";
import { NoticeBox } from "@/components/premium-ui";
import { Badge, Card, PageHeader } from "@/components/ui";
import { formatDate, formatEuro } from "@/lib/format";
import { listJobs } from "@/server/jobs";
import { requireWorkspace } from "@/server/session";

export const metadata: Metadata = { title: "Medien" };

const status = { queued: ["Wartet", "gray"], running: ["Läuft", "amber"], done: ["Fertig", "green"], failed: ["Fehlgeschlagen", "red"] } as const;
const providerLabel = { sandbox: "Sandbox", openai: "OpenAI", gemini: "Google", replicate: "Replicate", premium: "Premium" } as const;

const postable = <T extends { kind: string }>(list: T[]) => list.find((a) => a.kind === "video") ?? list.find((a) => a.kind === "image");

export default async function MedienPage() {
  const { workspace } = await requireWorkspace();
  const jobs = listJobs(workspace.id);
  const active = jobs.some((j) => j.status === "queued" || j.status === "running");

  return (
    <>
      <AutoRefresh active={active} />
      <PageHeader title="Medien" description="Erzeugte Bilder und Videos mit Ton. Neue Aufträge startest du bei den Vorschlägen." />
      {jobs.length === 0 && (
        <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
          Noch keine Medien. Öffne einen <Link href="/vorschlaege" className="text-brand-700 underline">Vorschlag</Link> und starte „Medien erzeugen“.
        </p>
      )}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {jobs.map((j) => {
          const [label, tone] = status[j.status];
          const sandbox = j.provider === "sandbox" || j.provider === "premium";
          const premium = j.provider === "premium";
          return (
            <Card key={j.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="brand">{j.kind === "image" ? "Bild" : "Video + Ton"}</Badge>
                  <Badge tone={premium ? "brand" : sandbox ? "amber" : "gray"}>{providerLabel[j.provider]}{sandbox && " · Mock"}</Badge>
                </div>
                <Badge tone={tone}>{label}</Badge>
              </div>
              <p className="mt-3 line-clamp-3 text-sm text-slate-700">{j.prompt}</p>
              {(j.status === "queued" || j.status === "running") && <p className="mt-3 text-sm text-slate-500" aria-live="polite">Wird erzeugt… Die Seite aktualisiert sich automatisch.</p>}
              {j.status === "failed" && <p role="alert" className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">{j.errorMessage}</p>}
              {j.status === "failed" && premium && <p className="mt-2 text-sm text-slate-700">Für diesen Auftrag wurde nichts berechnet.</p>}
              {j.status === "failed" && !premium && (
                <div className="mt-2">
                  <NoticeBox notice={{ id: "own-failed", level: "warning", title: "Der Auftrag mit deinem KI-Account ist fehlgeschlagen", text: "Du kannst es bei den Vorschlägen erneut versuchen oder Premium wählen. Premium ist kostenpflichtig und startet nur nach deiner ausdrücklichen Bestätigung. Es gibt keinen automatischen Wechsel." }} />
                  <Link href="/vorschlaege" className="mt-2 inline-block text-sm font-medium text-brand-700 underline">Zu den Vorschlägen (Premium ansehen)</Link>
                </div>
              )}
              {j.status === "done" && (
                <div className="mt-3 space-y-2">
                  {j.assets.map((a) =>
                    a.mime.startsWith("video/") ? (
                      <video key={a.id} controls playsInline className="w-full rounded-xl bg-slate-100" src={`/api/assets/${a.id}`} />
                    ) : a.mime.startsWith("image/") ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={a.id} alt={j.prompt.slice(0, 80)} className="w-full rounded-xl bg-slate-100" src={`/api/assets/${a.id}`} />
                    ) : a.mime.startsWith("audio/") ? (
                      <audio key={a.id} controls className="w-full" src={`/api/assets/${a.id}`} />
                    ) : null,
                  )}
                  {postable(j.assets) && <Link href={`/pipeline?medium=${postable(j.assets)!.id}`} className="inline-block text-sm font-medium text-brand-700 underline">Als Beitrag verwenden</Link>}
                  {sandbox && j.kind === "video" && <p className="text-xs text-slate-500">Sandbox: animiertes Platzhalterbild mit Testton, kein echtes Video.</p>}
                </div>
              )}
              <p className="mt-3 text-xs text-slate-500">
                {formatDate(j.createdAt)} · {j.status === "done" ? `${premium ? "Berechnet" : "Kosten"} ${formatEuro(j.costCents)}${premium ? " (Mock-Modell)" : sandbox ? " (simuliert)" : ""}` : `${premium ? "Bestätigter Preis" : "Schätzung"} ${formatEuro(j.estimatedCents)}`}
              </p>
            </Card>
          );
        })}
      </div>
    </>
  );
}
