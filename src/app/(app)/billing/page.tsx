import type { Metadata } from "next";
import { checkoutAction, devActivateAction, devCancelAction, portalAction } from "@/app/actions/billing";
import { Badge, Card, Notice, PageHeader } from "@/components/ui";
import { formatDate, formatEuro } from "@/lib/format";
import { billingConfig, getPlans } from "@/server/billing/plans";
import { getAccess, getSubscription } from "@/server/billing/subscription";
import { canEditWorkspace } from "@/server/permissions";
import { requireWorkspace } from "@/server/session";

export const metadata: Metadata = { title: "Abo & Billing" };

const btn = "inline-flex min-h-11 w-full items-center justify-center rounded-xl px-4 text-sm font-medium";
const primary = `${btn} bg-brand-600 text-white hover:bg-brand-700`;
const secondary = `${btn} border border-slate-300 bg-white text-slate-800 hover:bg-slate-50`;

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ ok?: string; fehler?: string; checkout?: string }> }) {
  const { workspace, role } = await requireWorkspace();
  const sp = await searchParams;
  const canManage = canEditWorkspace(role);
  const access = getAccess(workspace.id);
  const sub = getSubscription(workspace.id);
  const cfg = billingConfig();
  const plans = getPlans();
  const current = sub?.planMonths ? plans.find((p) => p.months === sub.planMonths) : undefined;
  const tone = access.level === "readonly" ? "red" : access.warning ? "amber" : "green";

  return (
    <>
      <PageHeader title="Abo & Billing" description="Wähle deine Laufzeit: 1, 3, 6 oder 12 Monate. Ohne aktives Abo oder Testzeitraum bleibt der Workspace schreibgeschützt." />
      {sp.ok && <p role="status" className="mb-4 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{sp.ok.slice(0, 200)}</p>}
      {sp.fehler && <p role="alert" className="mb-4 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">{sp.fehler.slice(0, 300)}</p>}
      {sp.checkout === "success" && <p role="status" className="mb-4 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">Danke! Die Zahlung wird verarbeitet. Der Status aktualisiert sich, sobald Stripe das bestätigt (meist wenige Sekunden).</p>}
      {sp.checkout === "cancel" && <p className="mb-4 rounded-xl bg-slate-100 px-3 py-2 text-sm text-slate-700">Der Checkout wurde abgebrochen. Es wurde nichts abgebucht.</p>}

      <Card title="Dein Status" className="mb-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={tone}>{access.level === "readonly" ? "Schreibgeschützt" : access.reason === "trial" ? "Testzeitraum" : "Aktiv"}</Badge>
          {sub?.source === "dev" && <Badge tone="amber">Test-Abo (Dev-Modus, keine Zahlung)</Badge>}
        </div>
        <p className="mt-2 text-sm">{access.message}</p>
        {current && <p className="mt-1 text-sm text-slate-600">Plan: <strong>{current.label}</strong> · {formatEuro(current.pricePerMonthCents)} / Monat</p>}
        {sub?.currentPeriodEnd && <p className="mt-1 text-xs text-slate-500">{sub.cancelAtPeriodEnd ? "Läuft aus am" : "Nächste Verlängerung / Periodenende:"} {formatDate(sub.currentPeriodEnd)}</p>}
        {access.trialEndsAt && access.reason === "trial" && <p className="mt-1 text-xs text-slate-500">Testzeitraum bis {formatDate(access.trialEndsAt)}</p>}
        {access.warning && <p role="status" className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">{access.warning}</p>}
        {canManage && sub?.source === "stripe" && sub.stripeCustomerId && cfg.stripeCheckout && (
          <form action={portalAction} className="mt-4 sm:max-w-xs"><button type="submit" className={secondary}>Zahlung &amp; Abo im Kundenportal verwalten</button></form>
        )}
        {canManage && sub?.source === "dev" && !sub.cancelAtPeriodEnd && (
          <form action={devCancelAction} className="mt-4 sm:max-w-xs"><button type="submit" className={secondary}>Test-Abo kündigen</button></form>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {plans.map((p) => {
          const isCurrent = current?.months === p.months && access.level === "full" && sub?.status === "active";
          return (
            <Card key={p.id} className={p.recommended ? "ring-2 ring-brand-500/30" : ""}>
              <div className="flex items-center justify-between"><h2 className="font-semibold">{p.label}</h2>{p.recommended && <Badge tone="brand">Beliebt</Badge>}</div>
              <p className="mt-2 text-2xl font-bold">{formatEuro(p.pricePerMonthCents)}<span className="text-sm font-normal text-slate-500"> / Monat</span></p>
              <p className="text-xs text-slate-500">Gesamt {formatEuro(p.totalCents)} für {p.months} {p.months === 1 ? "Monat" : "Monate"}</p>
              <ul className="mt-3 space-y-1 text-sm text-slate-600">{p.highlights.map((h) => <li key={h}>✓ {h}</li>)}</ul>
              <div className="mt-4">
                {!canManage ? <p className="text-xs text-slate-500">Nur Inhaber:in und Admins.</p>
                  : isCurrent ? <button disabled className={`${secondary} opacity-60`}>Aktueller Plan</button>
                  : cfg.stripeCheckout ? (
                    <form action={checkoutAction}><input type="hidden" name="months" value={p.months} /><button type="submit" className={primary}>Jetzt abonnieren</button></form>
                  ) : cfg.devMode ? (
                    <form action={devActivateAction}><input type="hidden" name="months" value={p.months} /><button type="submit" className={primary}>Test-Abo aktivieren</button></form>
                  ) : <button disabled className={`${secondary} opacity-60`}>Nicht verfügbar</button>}
              </div>
            </Card>
          );
        })}
      </div>
      <div className="mt-4 space-y-2">
        {!cfg.stripeCheckout && cfg.devMode && <Notice><strong>Dev-Modus:</strong> Stripe ist nicht eingerichtet. „Test-Abo aktivieren“ schaltet den Workspace ohne Zahlung frei und ist nur für Entwicklung und Tests gedacht.</Notice>}
        {!cfg.stripeCheckout && !cfg.devMode && <Notice>Die Bezahlung ist auf diesem Server noch nicht eingerichtet. Bitte wende dich an den Betreiber.</Notice>}
        <Notice>Preise sind Platzhalter und per Konfiguration änderbar. Apple- und Google-In-App-Käufe für native Apps folgen später.</Notice>
      </div>
    </>
  );
}
