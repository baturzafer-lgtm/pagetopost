import type { Metadata } from "next";
import Link from "next/link";
import { AutoRefresh } from "@/components/job-forms";
import { StepHint } from "@/components/steps";
import { NoticeBox } from "@/components/premium-ui";
import { Badge, Card, PageHeader } from "@/components/ui";
import { formatDate, formatEuro } from "@/lib/format";
import { listJobs } from "@/server/jobs";
import { requireWorkspace } from "@/server/session";

export const metadata: Metadata = { title: "Bilder & Videos" };

const status = { queued: ["Wartet", "gray"], running: ["Wird gemacht", "amber"], done: ["Fertig", "green"], failed: ["Fehlgeschlagen", "red"] } as const;
const providerLabel = { sandbox: "Test", openai: "OpenAI", gemini: "Google", replicate: "Replicate", premium: "Premium" } as const;

const postable = <T extends { kind: string }>(list: T[]) => list.find((a) => a.kind === "video") ?? list.find((a) => a.kind === "image");

export default async function MedienPage() {
  const { workspace } = await requireWorkspace();
  const jobs = listJobs(workspace.id);
  const active = jobs.some((j) => j.status === "queued" || j.status === "running");

  return (
    <>
      <AutoRefresh active={active} />
      <PageHeader title="Bilder & Videos" description="Hier erscheinen deine fertigen Bilder und Videos." />
      <StepHint step={3} text="Wenn dein Bild oder Video fertig ist, tippe auf „Weiter: Beitrag erstellen“." />
      {jobs.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center">
          <p className="text-sm text-slate-600">Noch nichts erzeugt. Wähle zuerst eine Idee und tippe dort auf „Bild oder Video erzeugen“.</p>
          <Link href="/vorschlaege" className="mt-3 inline-flex min-h-12 items-center justify-center rounded-xl bg-brand-600 px-6 text-base font-semibold text-white hover:bg-brand-700">Zu den Ideen</Link>
        </div>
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
              {(j.status === "queued" || j.status === "running") && <p className="mt-3 text-sm text-slate-500" aria-live="polite">Dein Bild oder Video wird gemacht. Das dauert einen Moment. Die Seite aktualisiert sich von selbst.</p>}
              {j.status === "failed" && <p role="alert" className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">{j.errorMessage}</p>}
              {j.status === "failed" && premium && <p className="mt-2 text-sm text-slate-700">Für diesen Auftrag wurde nichts berechnet.</p>}
              {j.status === "failed" && !premium && (
                <div className="mt-2">
                  <NoticeBox notice={{ id: "own-failed", level: "warning", title: "Der Auftrag mit deinem KI-Account ist fehlgeschlagen", text: "Du kannst es bei den Ideen erneut versuchen oder Premium wählen. Premium ist kostenpflichtig und startet nur nach deiner ausdrücklichen Bestätigung. Es gibt keinen automatischen Wechsel." }} />
                  <Link href="/vorschlaege" className="mt-2 inline-block text-sm font-medium text-brand-700 underline">Zu den Ideen (Premium ansehen)</Link>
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
                  {postable(j.assets) && <Link href={`/pipeline?medium=${postable(j.assets)!.id}`} className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-brand-600 px-6 text-base font-semibold text-white hover:bg-brand-700 sm:w-auto">Weiter: Beitrag erstellen →</Link>}
                  {sandbox && j.kind === "video" && <p className="text-xs text-slate-500">Test (Mock): animiertes Platzhalterbild mit Testton, kein echtes Video.</p>}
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
