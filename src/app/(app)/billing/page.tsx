import type { Metadata } from "next";
import { Badge, Button, Card, Notice, PageHeader } from "@/components/ui";
import { requireWorkspace } from "@/server/session";
import { store } from "@/lib/store";
import { formatEuro } from "@/lib/format";

export const metadata: Metadata = { title: "Abo & Billing" };

export default async function BillingPage() {
  await requireWorkspace();
  const current = store.getCurrentPlan();
  return (
    <>
      <PageHeader title="Abo & Billing" description="Wähle deine Laufzeit: 1, 3, 6 oder 12 Monate." />
      {current && <Card className="mb-4"><p className="text-sm">Aktuelles Abo: <strong>{current.label}</strong> · {formatEuro(current.pricePerMonthCents)} / Monat</p></Card>}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {store.listPlans().map((p) => (
          <Card key={p.id} className={p.recommended ? "ring-2 ring-brand-500/30" : ""}>
            <div className="flex items-center justify-between"><h2 className="font-semibold">{p.label}</h2>{p.recommended && <Badge tone="brand">Beliebt</Badge>}</div>
            <p className="mt-2 text-2xl font-bold">{formatEuro(p.pricePerMonthCents)}<span className="text-sm font-normal text-slate-500"> / Monat</span></p>
            <p className="text-xs text-slate-500">Gesamt {formatEuro(p.totalCents)} für {p.months} {p.months === 1 ? "Monat" : "Monate"}</p>
            <ul className="mt-3 space-y-1 text-sm text-slate-600">{p.highlights.map((h) => <li key={h}>✓ {h}</li>)}</ul>
            <div className="mt-4"><Button variant={p.id === current?.id ? "secondary" : "primary"} disabled>{p.id === current?.id ? "Aktuell" : "Auswählen"}</Button></div>
          </Card>
        ))}
      </div>
      <div className="mt-4"><Notice>Checkout (Stripe-Testmodus) folgt. Preise sind Platzhalter.</Notice></div>
    </>
  );
}
