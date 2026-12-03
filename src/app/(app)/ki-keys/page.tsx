import type { Metadata } from "next";
import { Badge, Card, Notice, PageHeader, Progress } from "@/components/ui";
import { formatEuro } from "@/lib/format";
import { budgetLevel, committedCents } from "@/server/budget-logic";
import { getBudgets } from "@/server/budget";
import { requireWorkspace } from "@/server/session";

export const metadata: Metadata = { title: "KI-Keys & Budgets" };

const scope = { generation: "Generierung (Bild, Video, Text)", ads: "Social Ads (nur Datenmodell/UI im MVP, kein Live-Ads)" } as const;

export default async function KiKeysPage() {
  const { workspace } = await requireWorkspace();
  const budgets = getBudgets(workspace.id);
  return (
    <>
      <PageHeader title="KI-Keys & Budgets" description="Eigene API-Keys einbinden und Kosten begrenzen. Kosten laufen direkt bei deinem KI-Anbieter." />
      <Card title="Budgets (Monat)">
        <div className="space-y-5">
          {budgets.map((b) => {
            const used = committedCents(b);
            const level = budgetLevel(used, b);
            return (
              <div key={b.scope}>
                <div className="flex flex-wrap justify-between gap-1 text-sm"><span className="font-medium">{scope[b.scope]}</span><span>{formatEuro(used)} / {formatEuro(b.hardCapCents)}</span></div>
                <div className="mt-2"><Progress value={used} max={Math.max(b.hardCapCents, 1)} tone={level === "ok" ? "brand" : level === "soft" ? "amber" : "red"} /></div>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">Soft-Cap {formatEuro(b.softCapCents)} (Warnung) · Hard-Cap {formatEuro(b.hardCapCents)} (Stopp) {level !== "ok" && <Badge tone={level === "soft" ? "amber" : "red"}>{level === "soft" ? "Soft-Cap erreicht" : "Gestoppt"}</Badge>}</p>
              </div>
            );
          })}
        </div>
      </Card>
      <div className="mt-4"><Notice>KI-Keys und Jobs folgen in den nächsten Schritten.</Notice></div>
    </>
  );
}
