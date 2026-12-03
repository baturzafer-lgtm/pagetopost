import type { Metadata } from "next";
import { Badge, Button, Card, PageHeader } from "@/components/ui";
import { requireWorkspace } from "@/server/session";
import { store } from "@/lib/store";
import { formatDate, platformLabel, postStatusLabel } from "@/lib/format";
import type { Post } from "@/lib/types";

export const metadata: Metadata = { title: "Pipeline & Freigabe" };

const columns: { title: string; statuses: Post["status"][] }[] = [
  { title: "Entwurf", statuses: ["draft"] },
  { title: "Freigabe", statuses: ["in_review", "approved"] },
  { title: "Geplant", statuses: ["scheduled"] },
  { title: "Historie", statuses: ["published", "failed"] },
];

export default async function PipelinePage() {
  await requireWorkspace();
  const posts = store.listPosts();
  return (
    <>
      <PageHeader title="Pipeline & Freigabe" description="Entwurf → Freigabe → geplanter oder sofortiger Post." />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {columns.map((c) => {
          const items = posts.filter((p) => c.statuses.includes(p.status));
          return (
            <section key={c.title} aria-label={c.title}>
              <h2 className="mb-2 flex items-center justify-between text-sm font-semibold">{c.title}<span className="text-xs font-normal text-slate-500">{items.length}</span></h2>
              <div className="space-y-3">
                {items.length === 0 && <p className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500">Nichts hier</p>}
                {items.map((p) => (
                  <Card key={p.id}>
                    <div className="flex items-center justify-between gap-2">
                      <Badge tone="brand">{platformLabel[p.platform]}</Badge>
                      <Badge tone={p.status === "published" ? "green" : p.status === "failed" ? "red" : "gray"}>{postStatusLabel[p.status]}</Badge>
                    </div>
                    <p className="mt-2 text-sm">{p.caption}</p>
                    <p className="mt-1 text-xs text-slate-500">{p.scheduledAt ? `Geplant: ${formatDate(p.scheduledAt)}` : p.publishedAt ? `Gesendet: ${formatDate(p.publishedAt)}` : "Kein Termin"}</p>
                    {p.status === "in_review" && <div className="mt-3 flex gap-2"><Button disabled>Freigeben</Button><Button variant="secondary" disabled>Ablehnen</Button></div>}
                  </Card>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
