import type { Metadata } from "next";
import { Badge, Button, Card, Notice, PageHeader, Progress } from "@/components/ui";
import { requireWorkspace } from "@/server/session";
import { store } from "@/lib/store";
import { formatDate, formatEuro } from "@/lib/format";

export const metadata: Metadata = { title: "KI-Keys & Budgets" };

const jobStatus = { queued: ["Wartet", "gray"], running: ["Läuft", "amber"], done: ["Fertig", "green"], failed: ["Fehler", "red"], stopped_by_budget: ["Budget-Stopp", "red"] } as const;
const scope = { generation: "Generierung", ads: "Social Ads (nur Datenmodell/UI im MVP)" } as const;

export default async function KiKeysPage() {
  await requireWorkspace();
  return (
    <>
      <PageHeader title="KI-Keys & Budgets" description="Eigene API-Keys einbinden und Kosten begrenzen. Kosten laufen direkt bei deinem KI-Anbieter." />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="KI-Anbieter">
          <ul className="divide-y divide-slate-100">
            {store.listAiKeys().map((k) => (
              <li key={k.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <div><p className="font-medium">{k.label}</p><p className="font-mono text-xs text-slate-500">{k.maskedKey}</p></div>
                <div className="flex items-center gap-2">
                  <Badge tone={k.status === "connected" ? "green" : "gray"}>{k.status === "connected" ? "Verbunden" : "Fehlt"}</Badge>
                  <Button variant="secondary" disabled>{k.status === "connected" ? "Ändern" : "Hinzufügen"}</Button>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-3"><Notice>Schlüssel werden später serverseitig verschlüsselt gespeichert – nie im Browser oder Repo.</Notice></div>
        </Card>
        <Card title="Budgets (Monat)">
          <div className="space-y-5">
            {store.listBudgets().map((b) => {
              const s = store.budgetState(b);
              return (
                <div key={b.id}>
                  <div className="flex justify-between text-sm"><span className="font-medium">{scope[b.scope]}</span><span>{formatEuro(b.spentCents)} / {formatEuro(b.hardCapCents)}</span></div>
                  <div className="mt-2"><Progress value={b.spentCents} max={b.hardCapCents} tone={s === "ok" ? "brand" : s === "soft" ? "amber" : "red"} /></div>
                  <p className="mt-1 text-xs text-slate-500">Soft-Cap {formatEuro(b.softCapCents)} (Warnung) · Hard-Cap {formatEuro(b.hardCapCents)} (Stopp)</p>
                </div>
              );
            })}
          </div>
        </Card>
      </div>
      <Card title="Generierungs-Jobs" className="mt-4">
        <ul className="divide-y divide-slate-100">
          {store.listJobs().map((j) => {
            const [label, tone] = jobStatus[j.status];
            return (
              <li key={j.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span>{j.kind === "video" ? "Video" : "Bild"} · {j.provider} · <span className="text-slate-500">{formatDate(j.createdAt)}</span></span>
                <span className="flex items-center gap-2"><span className="text-slate-600">{formatEuro(j.costCents)}</span><Badge tone={tone}>{label}</Badge></span>
              </li>
            );
          })}
        </ul>
      </Card>
    </>
  );
}
