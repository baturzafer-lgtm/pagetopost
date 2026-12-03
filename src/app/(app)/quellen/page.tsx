import type { Metadata } from "next";
import { Badge, Button, Card, PageHeader, inputCls } from "@/components/ui";
import { store } from "@/lib/store";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Quellen" };

const status = { pending: ["Wartet", "gray"], crawling: ["Wird gelesen…", "amber"], ready: ["Bereit", "green"], error: ["Fehler", "red"] } as const;

export default function QuellenPage() {
  return (
    <>
      <PageHeader title="Quellen" description="Homepages, aus denen PageToPost Inhalte für deine Posts liest." />
      <Card className="mb-4">
        <form className="flex flex-col gap-3 sm:flex-row">
          <input type="url" placeholder="https://www.deine-seite.de" aria-label="Homepage-URL" className={inputCls} />
          <Button type="submit" disabled>Quelle hinzufügen</Button>
        </form>
      </Card>
      <div className="grid grid-cols-1 gap-3">
        {store.listSources().map((s) => {
          const [label, tone] = status[s.status];
          return (
            <Card key={s.id}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="truncate font-semibold">{s.title}</h2>
                  <p className="truncate text-sm text-slate-500">{s.url}</p>
                </div>
                <Badge tone={tone}>{label}</Badge>
              </div>
              <p className="mt-3 text-xs text-slate-600">{s.pagesFound} Seiten · {s.imagesFound} Bilder · Zuletzt: {formatDate(s.lastCrawledAt)}</p>
            </Card>
          );
        })}
      </div>
    </>
  );
}
