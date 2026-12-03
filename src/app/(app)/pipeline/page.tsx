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
import { listSuggestions } from "@/server/sources";

export const metadata: Metadata = { title: "Pipeline & Freigabe" };

const columns: { title: string; statuses: Post["status"][] }[] = [
  { title: "Entwurf", statuses: ["draft"] },
  { title: "Freigabe", statuses: ["in_review", "approved"] },
  { title: "Geplant", statuses: ["scheduled", "posting"] },
  { title: "Historie", statuses: ["posted", "failed", "removed"] },
];

const btn = "inline-flex min-h-10 items-center justify-center rounded-xl px-3 text-sm font-medium";
const primary = `${btn} bg-brand-600 text-white hover:bg-brand-700`;
const secondary = `${btn} border border-slate-300 bg-white text-slate-800 hover:bg-slate-50`;
const danger = `${btn} border border-rose-200 bg-white text-rose-700 hover:bg-rose-50`;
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
  const suggestion = sp.vorschlag ? listSuggestions(workspace.id).find((s) => s.id === sp.vorschlag) : undefined;
  const mediumId = sp.medium && assets.some((a) => a.id === sp.medium) ? sp.medium : "";
  const eventsOf = new Map(posts.map((p) => [p.id, listPostEvents(workspace.id, p.id)]));
  const assetOf = new Map(assets.map((a) => [a.id, a]));
  const posting = posts.some((p) => p.status === "posting");

  return (
    <>
      <AutoRefresh active={posting} />
      <PageHeader title="Pipeline & Freigabe" description="Entwurf → Freigabe → sofort oder geplant veröffentlichen. Freigeben, planen und senden dürfen Inhaber:in und Admins." />
      {sp.ok && <p role="status" className="mb-4 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{sp.ok.slice(0, 200)}</p>}
      {sp.fehler && <p role="alert" className="mb-4 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">{sp.fehler.slice(0, 300)}</p>}

      {canEdit && (
        <details open={!!(suggestion || mediumId)} className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <summary className="cursor-pointer text-sm font-semibold">Neuer Beitrag</summary>
          {accounts.length === 0 ? (
            <p className="mt-3 text-sm text-slate-600">Es ist noch kein Kanal verbunden. <Link href="/social" className="text-brand-700 underline">Social Accounts verbinden</Link> (auch als Mock möglich).</p>
          ) : (
            <form action={createPostAction} className="mt-3 space-y-3">
              {suggestion && <input type="hidden" name="suggestionId" value={suggestion.id} />}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-sm font-medium">Kanal
                  <select name="platform" required className={`${inputCls} mt-1`}>
                    {accounts.map((a) => <option key={a.id} value={a.platform}>{platformLabel[a.platform]}{a.mode === "sandbox" ? " (Mock)" : ""}</option>)}
                  </select>
                </label>
                <label className="block text-sm font-medium">Medium (optional)
                  <select name="mediaAssetId" defaultValue={mediumId} className={`${inputCls} mt-1`}>
                    <option value="">Nur Text</option>
                    {assets.map((a) => <option key={a.id} value={a.id}>{a.kind === "image" ? "Bild" : "Video"}{a.sandbox ? " (Mock)" : ""}: {a.prompt.slice(0, 40)}</option>)}
                  </select>
                </label>
              </div>
              <label className="block text-sm font-medium">Text
                <textarea name="caption" required rows={4} maxLength={5000} defaultValue={suggestion ? `${suggestion.title}\n\n${suggestion.body}` : ""} className={`${inputCls} mt-1`} />
              </label>
              <button type="submit" className={primary}>Entwurf anlegen</button>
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
                {items.length === 0 && <p className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500">Nichts hier</p>}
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
                      {p.status === "posting" && <p className="mt-2 text-sm text-slate-600" aria-live="polite">Wird gesendet…</p>}
                      {p.status === "failed" && (
                        <p role="alert" className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-800">
                          {p.errorMessage} {p.retryAt ? `Nächster automatischer Versuch: ${formatDate(p.retryAt)}.` : "Kein automatischer Versuch mehr."}
                        </p>
                      )}
                      {p.externalUrl && <p className="mt-1 text-xs"><a href={p.externalUrl} target="_blank" rel="noopener noreferrer" className="text-brand-700 underline">Beitrag ansehen</a></p>}
                      <div className="mt-3 flex flex-wrap gap-2">
                        {p.status === "draft" && canEdit && !canApprove && <Op id={p.id} op="submit" label="Zur Freigabe" cls={primary} />}
                        {p.status === "draft" && canApprove && <Op id={p.id} op="approve" label="Freigeben" cls={primary} />}
                        {p.status === "draft" && canApprove && <Op id={p.id} op="submit" label="Zur Freigabe" />}
                        {p.status === "in_review" && canApprove && <><Op id={p.id} op="approve" label="Freigeben" cls={primary} /><Op id={p.id} op="reject" label="Ablehnen" /></>}
                        {(p.status === "approved" || p.status === "scheduled") && canApprove && <Op id={p.id} op="publish" label="Jetzt veröffentlichen" cls={primary} />}
                        {p.status === "approved" && canApprove && <Op id={p.id} op="reject" label="Zurücksetzen" />}
                        {p.status === "scheduled" && canApprove && <Op id={p.id} op="unschedule" label="Planung aufheben" />}
                        {p.status === "failed" && canApprove && <Op id={p.id} op="retry" label="Erneut versuchen" cls={primary} />}
                        {p.status === "posted" && canApprove && <Op id={p.id} op="remove" label="Bei Plattform löschen" cls={danger} />}
                        {["draft", "in_review"].includes(p.status) && canEdit && <Op id={p.id} op="remove" label="Löschen" cls={danger} />}
                        {["approved", "scheduled", "failed", "removed"].includes(p.status) && canApprove && <Op id={p.id} op="remove" label={p.status === "removed" ? "Aus Liste entfernen" : "Löschen"} cls={danger} />}
                      </div>
                      {["draft", "in_review", "approved", "scheduled"].includes(p.status) && canApprove && (
                        <form action={postOpAction} className="mt-3 flex flex-wrap items-end gap-2">
                          <input type="hidden" name="id" value={p.id} />
                          <input type="hidden" name="op" value="schedule" />
                          <label className="text-xs font-medium text-slate-600">Planen (Wiener Zeit)
                            <input type="datetime-local" name="when" required className={`${inputCls} mt-1`} />
                          </label>
                          <button type="submit" className={secondary}>{p.status === "scheduled" ? "Neu planen" : "Planen"}</button>
                        </form>
                      )}
                      <details className="mt-3 text-xs text-slate-600">
                        <summary className="cursor-pointer">Verlauf</summary>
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
