import type { Metadata } from "next";
import Link from "next/link";
import { NoticeList } from "@/components/premium-ui";
import { premiumBudgetNotices } from "@/server/premium/logic";
import { Badge, Card, PageHeader, Progress } from "@/components/ui";
import { formatEuro, platformLabel, postStatusLabel } from "@/lib/format";
import { getBudget } from "@/server/budget";
import { budgetLevel, committedCents } from "@/server/budget-logic";
import { listPosts } from "@/server/posts";
import { requireWorkspace } from "@/server/session";
import { listAccounts } from "@/server/social";
import { listSources, listSuggestions } from "@/server/sources";

export const metadata: Metadata = { title: "Übersicht" };

export default async function DashboardPage() {
  const { workspace } = await requireWorkspace();
  const gen = getBudget(workspace.id, "generation");
  const used = committedCents(gen);
  const premiumNotices = premiumBudgetNotices(getBudget(workspace.id, "premium")).filter((n) => n.level !== "info");
  const posts = listPosts(workspace.id);
  const sources = listSources(workspace.id);
  const openSuggestions = listSuggestions(workspace.id).filter((s) => s.status === "open").length;
  const inReview = posts.filter((p) => p.status === "in_review").length;
  const connected = listAccounts(workspace.id).filter((a) => a.status === "connected").length;
  const state = budgetLevel(used, gen);

  const stats = [
    { label: "Quellen", value: sources.length, href: "/quellen" },
    { label: "Offene Vorschläge", value: openSuggestions, href: "/vorschlaege" },
    { label: "Wartet auf Freigabe", value: inReview, href: "/pipeline" },
    { label: "Verbundene Kanäle", value: connected, href: "/social" },
  ];

  return (
    <>
      <PageHeader title={`Hallo, ${workspace.name}`} description="Dein Überblick über Quellen, Pipeline, Budgets und Kanäle." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm hover:border-brand-500">
            <p className="text-2xl font-semibold">{s.value}</p>
            <p className="text-xs text-slate-600">{s.label}</p>
          </Link>
        ))}
      </div>
      {premiumNotices.length > 0 && <div className="mt-4"><NoticeList notices={premiumNotices} /><Link href="/billing#journal" className="mt-2 inline-block text-sm font-medium text-brand-700 underline">Zur Premium-Abrechnung</Link></div>}
      {sources.length === 0 && (
        <p className="mt-4 rounded-xl border border-dashed border-brand-500/40 bg-brand-50 px-4 py-3 text-sm text-brand-700">
          Noch keine Quelle. <Link href="/quellen" className="font-medium underline">Homepage importieren</Link>, um Vorschläge zu erhalten.
        </p>
      )}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Generierungs-Budget (Monat)">
          <div className="flex items-baseline justify-between text-sm">
            <span className="text-xl font-semibold">{formatEuro(used)}</span>
            <span className="text-slate-500">von {formatEuro(gen.hardCapCents)}</span>
          </div>
          <div className="mt-2"><Progress value={used} max={Math.max(gen.hardCapCents, 1)} tone={state === "ok" ? "brand" : state === "soft" ? "amber" : "red"} /></div>
          <p className="mt-2 text-xs text-slate-500">Soft-Cap {formatEuro(gen.softCapCents)} · Hard-Cap stoppt neue Jobs.</p>
        </Card>
        <Card title="Letzte Beiträge">
          {posts.length === 0 && <p className="text-sm text-slate-500">Noch keine Beiträge. <Link href="/pipeline" className="text-brand-700 underline">Zur Pipeline</Link></p>}
          <ul className="divide-y divide-slate-100">
            {posts.slice(0, 4).map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="min-w-0 truncate"><strong>{platformLabel[p.platform]}</strong> · {p.caption}</span>
                <Badge tone={p.status === "posted" ? "green" : p.status === "in_review" ? "amber" : "gray"}>{postStatusLabel[p.status]}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
