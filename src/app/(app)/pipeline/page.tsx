import type { Metadata } from "next";
import Link from "next/link";
import { createPostAction, postOpAction } from "@/app/actions/posts";
import { AutoRefresh } from "@/components/job-forms";
import { Badge, Card, inputCls, PageHeader } from "@/components/ui";
import { formatDate, platformLabel, postStatusLabel } from "@/lib/format";
import type { Post } from "@/lib/types";
import { canEditContent, canEditWorkspace } from "@/server/permissions";
import { listPostableAssets, listPostEvents, listPosts } from "@/server/posts";
import { requireWorkspace } from "@/server/session";
import { listAccounts } from "@/server/social";
import { listJobs } from "@/server/jobs";
import { StepHint } from "@/components/steps";
import { listSuggestions } from "@/server/sources";

export const metadata: Metadata = { title: "Freigeben & posten" };

const columns: { title: string; statuses: Post["status"][] }[] = [
  { title: "Entwurf", statuses: ["draft"] },
  { title: "Wartet auf Freigabe", statuses: ["in_review", "approved"] },
  { title: "Geplant", statuses: ["scheduled", "posting"] },
  { title: "Fertig", statuses: ["posted", "failed", "removed"] },
];

const btn = "inline-flex min-h-10 items-center justify-center rounded-xl px-3 text-sm font-medium";
const primary = `${btn} bg-brand-600 text-white hover:bg-brand-700`;
const bigPrimary = "inline-flex min-h-12 items-center justify-center rounded-xl bg-brand-600 px-5 text-base font-semibold text-white hover:bg-brand-700";
const secondary = `${btn} border border-slate-300 bg-white text-slate-800 hover:bg-slate-50`;
const danger = `${btn} border border-rose-200 bg-white text-rose-700 hover:bg-rose-50`;
const captionFrom = (s: { kind: string; title: string; body: string }) =>
  s.kind === "text" ? `${s.title}\n\n${s.body}` : s.title.replace(/^(Bildidee|Videoidee|Bild|Video):\s*/i, "");
const hint: Partial<Record<Post["status"], string>> = {
  draft: "Prüfe den Text. Dann gib den Beitrag frei.",
  in_review: "Wartet darauf, dass jemand freigibt.",
  approved: "Freigegeben. Jetzt veröffentlichen oder planen.",
  scheduled: "Wird zur geplanten Zeit automatisch gesendet.",
  posted: "Erledigt. Der Beitrag ist draußen.",
};
const tone = (s: Post["status"]) => (s === "posted" ? "green" : s === "failed" ? "red" : s === "in_review" || s === "posting" ? "amber" : s === "scheduled" || s === "approved" ? "brand" : "gray");

function Op({ id, op, label, cls = secondary }: { id: string; op: string; label: string; cls?: string }) {
  return (
    <form action={postOpAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="op" value={op} />
      <button type="submit" className={cls}>{label}</button>
    </form>
  );
}

export default async function PipelinePage({ searchParams }: { searchParams: Promise<{ vorschlag?: string; medium?: string; ok?: string; fehler?: string }> }) {
  const { workspace, role } = await requireWorkspace();
  const sp = await searchParams;
  const canEdit = canEditContent(role);
  const canApprove = canEditWorkspace(role);
  const posts = listPosts(workspace.id);
  const accounts = listAccounts(workspace.id);
  const assets = listPostableAssets(workspace.id);
  const mediumId = sp.medium && assets.some((a) => a.id === sp.medium) ? sp.medium : "";
  const mediumJob = mediumId ? listJobs(workspace.id).find((j) => j.assets.some((a) => a.id === mediumId)) : undefined;
  const suggestionId = sp.vorschlag ?? mediumJob?.suggestionId ?? undefined;
  const suggestion = suggestionId ? listSuggestions(workspace.id).find((s) => s.id === suggestionId) : undefined;
  const eventsOf = new Map(posts.map((p) => [p.id, listPostEvents(workspace.id, p.id)]));
  const assetOf = new Map(assets.map((a) => [a.id, a]));
  const posting = posts.some((p) => p.status === "posting");

  return (
    <>
      <AutoRefresh active={posting} />
      <PageHeader title="Freigeben & posten" description="So kommt dein Beitrag ins Netz: Beitrag anlegen, freigeben, veröffentlichen." />
      <StepHint step={4} text="Lege einen Beitrag an und tippe auf „Freigeben und jetzt posten“. Bei Test-Kanälen (Mock) wird nichts wirklich veröffentlicht." />
      {sp.ok && <p role="status" className="mb-4 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{sp.ok.slice(0, 200)}</p>}
      {sp.fehler && <p role="alert" className="mb-4 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">{sp.fehler.slice(0, 300)}</p>}

      {canEdit && (
        <details open={!!(suggestion || mediumId) || posts.length === 0} className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <summary className="flex min-h-12 cursor-pointer items-center text-base font-semibold">+ Neuen Beitrag anlegen</summary>
          {accounts.length === 0 ? (
            <div className="mt-3 rounded-xl bg-amber-50 p-4">
              <p className="text-sm text-amber-900">Zuerst brauchst du einen Kanal, auf dem gepostet wird. Zum Ausprobieren reicht ein Test-Kanal (Mock).</p>
              <Link href="/social" className="mt-3 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-brand-600 px-6 text-base font-semibold text-white hover:bg-brand-700 sm:w-auto">Kanal verbinden</Link>
            </div>
          ) : (
            <form action={createPostAction} className="mt-3 space-y-3">
              {suggestion && <input type="hidden" name="suggestionId" value={suggestion.id} />}
              {mediumId && (
                <div>
                  <p className="mb-1 text-sm font-medium">Dein Bild oder Video</p>
                  {assetOf.get(mediumId)?.kind === "video"
                    ? <video controls playsInline className="max-h-48 rounded-xl bg-slate-100" src={`/api/assets/${mediumId}`} />
                    // eslint-disable-next-line @next/next/no-img-element
                    : <img alt="Dein Bild" className="max-h-48 rounded-xl bg-slate-100" src={`/api/assets/${mediumId}`} />}
                </div>
              )}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-sm font-medium">Wohin soll gepostet werden?
                  <select name="platform" required className={`${inputCls} mt-1`}>
                    {accounts.map((a) => <option key={a.id} value={a.platform}>{platformLabel[a.platform]}{a.mode === "sandbox" ? " (Test, Mock)" : ""}</option>)}
                  </select>
                </label>
                <label className="block text-sm font-medium">Bild oder Video
                  <select name="mediaAssetId" defaultValue={mediumId} className={`${inputCls} mt-1`}>
                    <option value="">Nur Text, ohne Bild</option>
                    {assets.map((a) => <option key={a.id} value={a.id}>{a.kind === "image" ? "Bild" : "Video"}{a.sandbox ? " (Mock)" : ""}: {a.prompt.slice(0, 40)}</option>)}
                  </select>
                </label>
              </div>
              <label className="block text-sm font-medium">Text des Beitrags
                <textarea name="caption" required rows={5} maxLength={5000} defaultValue={suggestion ? captionFrom(suggestion) : ""} className={`${inputCls} mt-1`} />
                <span className="mt-1 block text-xs font-normal text-slate-500">Du kannst den Text noch ändern. Instagram, TikTok und YouTube brauchen ein Bild oder Video.</span>
              </label>
              <button type="submit" className={`${primary} min-h-12 w-full px-6 text-base sm:w-auto`}>Beitrag anlegen</button>
            </form>
          )}
        </details>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {columns.map((c) => {
          const items = posts.filter((p) => c.statuses.includes(p.status));
          return (
            <section key={c.title} aria-label={c.title}>
              <h2 className="mb-2 flex items-center justify-between text-sm font-semibold">{c.title}<span className="text-xs font-normal text-slate-500">{items.length}</span></h2>
              <div className="space-y-3">
                {items.length === 0 && <p className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500">Hier ist noch nichts.</p>}
                {items.map((p) => {
                  const asset = p.mediaAssetId ? assetOf.get(p.mediaAssetId) : undefined;
                  const account = accounts.find((a) => a.platform === p.platform);
                  const mock = p.status === "posted" || p.status === "removed" ? p.sandbox : account?.mode === "sandbox";
                  return (
                    <Card key={p.id}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5"><Badge tone="brand">{platformLabel[p.platform]}</Badge>{mock && <Badge tone="amber">Mock</Badge>}</span>
                        <Badge tone={tone(p.status)}>{postStatusLabel[p.status]}</Badge>
                      </div>
                      {p.mediaAssetId && (
                        asset?.kind === "video" && asset.mime.startsWith("video/")
                          ? <video controls playsInline className="mt-2 w-full rounded-xl bg-slate-100" src={`/api/assets/${p.mediaAssetId}`} />
                          // eslint-disable-next-line @next/next/no-img-element
                          : <img alt="Medium zum Beitrag" className="mt-2 max-h-40 w-full rounded-xl bg-slate-100 object-cover" src={`/api/assets/${p.mediaAssetId}`} />
                      )}
                      <p className="mt-2 whitespace-pre-line break-words text-sm">{p.caption.length > 220 ? `${p.caption.slice(0, 220)}…` : p.caption}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {p.status === "posted" ? `Gesendet: ${formatDate(p.postedAt!)}` : p.scheduledAt && p.status === "scheduled" ? `Geplant: ${formatDate(p.scheduledAt)}` : `Angelegt: ${formatDate(p.createdAt)}`}
                      </p>
                      {hint[p.status] && p.status !== "failed" && <p className="mt-2 text-xs text-slate-600">{hint[p.status]}</p>}
                      {p.status === "posting" && <p className="mt-2 text-sm text-slate-600" aria-live="polite">Wird gesendet…</p>}
                      {p.status === "failed" && (
                        <p role="alert" className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-800">
                          {p.errorMessage} {p.retryAt ? `Nächster automatischer Versuch: ${formatDate(p.retryAt)}.` : "Kein automatischer Versuch mehr."}
                        </p>
                      )}
                      {p.externalUrl && <p className="mt-1 text-xs"><a href={p.externalUrl} target="_blank" rel="noopener noreferrer" className="text-brand-700 underline">Beitrag ansehen</a></p>}
                      <div className="mt-3 flex flex-wrap gap-2">
                        {p.status === "draft" && canEdit && !canApprove && <Op id={p.id} op="submit" label="Zur Freigabe" cls={primary} />}
                        {p.status === "draft" && canApprove && <Op id={p.id} op="approve_publish" label="Freigeben und jetzt posten" cls={bigPrimary} />}
                        {p.status === "draft" && canApprove && <Op id={p.id} op="approve" label="Nur freigeben" />}
                        {p.status === "draft" && canApprove && <Op id={p.id} op="submit" label="Zur Freigabe" />}
                        {p.status === "in_review" && canApprove && <><Op id={p.id} op="approve_publish" label="Freigeben und jetzt posten" cls={bigPrimary} /><Op id={p.id} op="approve" label="Nur freigeben" /><Op id={p.id} op="reject" label="Ablehnen" /></>}
                        {(p.status === "approved" || p.status === "scheduled") && canApprove && <Op id={p.id} op="publish" label="Jetzt veröffentlichen" cls={bigPrimary} />}
                        {p.status === "approved" && canApprove && <Op id={p.id} op="reject" label="Zurücksetzen" />}
                        {p.status === "scheduled" && canApprove && <Op id={p.id} op="unschedule" label="Planung aufheben" />}
                        {p.status === "failed" && canApprove && <Op id={p.id} op="retry" label="Erneut versuchen" cls={primary} />}
                        {p.status === "posted" && canApprove && <Op id={p.id} op="remove" label="Bei Plattform löschen" cls={danger} />}
                        {["draft", "in_review"].includes(p.status) && canEdit && <Op id={p.id} op="remove" label="Löschen" cls={danger} />}
                        {["approved", "scheduled", "failed", "removed"].includes(p.status) && canApprove && <Op id={p.id} op="remove" label={p.status === "removed" ? "Aus Liste entfernen" : "Löschen"} cls={danger} />}
                      </div>
                      {["draft", "in_review", "approved", "scheduled"].includes(p.status) && canApprove && (
                        <details className="mt-3 text-sm"><summary className="min-h-9 cursor-pointer text-slate-700">Später posten (planen)</summary>
                        <form action={postOpAction} className="mt-2 flex flex-wrap items-end gap-2">
                          <input type="hidden" name="id" value={p.id} />
                          <input type="hidden" name="op" value="schedule" />
                          <label className="text-xs font-medium text-slate-600">Datum und Uhrzeit (Wiener Zeit)
                            <input type="datetime-local" name="when" required className={`${inputCls} mt-1`} />
                          </label>
                          <button type="submit" className={secondary}>{p.status === "scheduled" ? "Neu planen" : "Planen"}</button>
                        </form></details>
                      )}
                      <details className="mt-3 text-xs text-slate-600">
                        <summary className="cursor-pointer">Was ist passiert? (Verlauf)</summary>
                        <ul className="mt-1 space-y-0.5">{eventsOf.get(p.id)?.map((e, i) => <li key={i}>{formatDate(e.at)}: {e.message}</li>)}</ul>
                      </details>
                    </Card>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
