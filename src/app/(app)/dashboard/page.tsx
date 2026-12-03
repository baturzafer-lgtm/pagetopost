import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card, PageHeader, Progress } from "@/components/ui";
import { store } from "@/lib/store";
import { formatEuro, platformLabel, postStatusLabel } from "@/lib/format";

export const metadata: Metadata = { title: "Übersicht" };

export default function DashboardPage() {
  const ws = store.getWorkspace();
  const gen = store.listBudgets().find((b) => b.scope === "generation")!;
  const posts = store.listPosts();
  const openSuggestions = store.listSuggestions().filter((s) => s.status === "open").length;
  const inReview = posts.filter((p) => p.status === "in_review").length;
  const connected = store.listSocialAccounts().filter((a) => a.status === "connected" || a.status === "sandbox").length;
  const state = store.budgetState(gen);

  const stats = [
    { label: "Quellen", value: store.listSources().length, href: "/quellen" },
    { label: "Offene Vorschläge", value: openSuggestions, href: "/vorschlaege" },
    { label: "Wartet auf Freigabe", value: inReview, href: "/pipeline" },
    { label: "Verbundene Kanäle", value: connected, href: "/social" },
  ];

  return (
    <>
      <PageHeader title={`Hallo, ${ws.name}`} description="Dein Überblick über Quellen, Pipeline, Budgets und Kanäle." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm hover:border-brand-500">
            <p className="text-2xl font-semibold">{s.value}</p>
            <p className="text-xs text-slate-600">{s.label}</p>
          </Link>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Generierungs-Budget (Monat)">
          <div className="flex items-baseline justify-between text-sm">
            <span className="text-xl font-semibold">{formatEuro(gen.spentCents)}</span>
            <span className="text-slate-500">von {formatEuro(gen.hardCapCents)}</span>
          </div>
          <div className="mt-2"><Progress value={gen.spentCents} max={gen.hardCapCents} tone={state === "ok" ? "brand" : state === "soft" ? "amber" : "red"} /></div>
          <p className="mt-2 text-xs text-slate-500">Soft-Cap {formatEuro(gen.softCapCents)} · Hard-Cap stoppt neue Jobs.</p>
        </Card>
        <Card title="Letzte Posts">
          <ul className="divide-y divide-slate-100">
            {posts.slice(0, 4).map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="min-w-0 truncate"><strong>{platformLabel[p.platform]}</strong> · {p.caption}</span>
                <Badge tone={p.status === "published" ? "green" : p.status === "in_review" ? "amber" : "gray"}>{postStatusLabel[p.status]}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
