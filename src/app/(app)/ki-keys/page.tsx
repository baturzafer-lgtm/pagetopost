import type { Metadata } from "next";
import { BudgetForm, KeyActions, KeyForm } from "@/components/ai-forms";
import Link from "next/link";
import { NoticeList, PriceTable } from "@/components/premium-ui";
import { getPremiumServices } from "@/server/premium/catalog";
import { premiumBudgetNotices } from "@/server/premium/logic";
import { Badge, Card, PageHeader, Progress } from "@/components/ui";
import { formatDate, formatEuro } from "@/lib/format";
import { AI_PROVIDER_IDS, getAdapter } from "@/server/ai";
import { listKeys } from "@/server/ai-keys";
import { getBudgets } from "@/server/budget";
import { budgetLevel, committedCents } from "@/server/budget-logic";
import { canEditWorkspace } from "@/server/permissions";
import { requireWorkspace } from "@/server/session";

export const metadata: Metadata = { title: "KI & Kosten" };

const scopeTitle = { generation: "Bilder, Videos und Texte mit deinem KI-Konto", ads: "Werbeanzeigen", premium: "Premium (PageToPost-KI)" } as const;
const statusBadge = { untested: ["gray", "Noch nicht getestet"], valid: ["green", "Key funktioniert"], invalid: ["red", "Key abgelehnt"] } as const;

export default async function KiKeysPage() {
  const { workspace, role } = await requireWorkspace();
  const canEdit = canEditWorkspace(role);
  const keys = listKeys(workspace.id);
  const budgets = getBudgets(workspace.id);

  return (
    <>
      <PageHeader title="KI & Kosten" description="Hier legst du fest, womit Bilder und Videos entstehen und wie viel sie höchstens kosten dürfen. Zum Ausprobieren musst du hier nichts tun." />

      <Card title="Dein KI-Konto (freiwillig)">
        <p className="mb-3 text-sm text-slate-600">Ohne Key bekommst du Test-Bilder (Mock). Mit deinem eigenen KI-Key entstehen echte Bilder und Videos, die Kosten laufen bei deinem Anbieter. Der Key wird verschlüsselt gespeichert und nie angezeigt.</p>
        <ul className="divide-y divide-slate-100">
          {AI_PROVIDER_IDS.map((id) => {
            const adapter = getAdapter(id);
            const key = keys.find((k) => k.provider === id);
            const [tone, label] = key ? statusBadge[key.status] : (["gray", "Kein Key"] as const);
            return (
              <li key={id} className="py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium">{adapter.label}</p>
                    <p className="text-xs text-slate-500">
                      {[adapter.models.text && `Text: ${adapter.models.text}`, adapter.models.image && `Bild: ${adapter.models.image}`, adapter.models.video && `Video: ${adapter.models.video}`].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <Badge tone={tone}>{label}</Badge>
                </div>
                {key && (
                  <div className="mt-2 space-y-2 text-sm">
                    <p>Gespeichert: <code className="rounded bg-slate-100 px-1.5 py-0.5">{key.maskedKey}</code></p>
                    {key.lastTestedAt && <p className={key.status === "valid" ? "text-emerald-700" : "text-rose-700"}>{key.lastTestMessage} <span className="text-slate-500">({formatDate(key.lastTestedAt)})</span></p>}
                    {canEdit && <KeyActions provider={id} />}
                  </div>
                )}
                <KeyForm provider={id} label={adapter.label} hasKey={!!key} canEdit={canEdit} />
              </li>
            );
          })}
        </ul>
        {!canEdit && <p className="mt-3 text-sm text-slate-500">Nur Inhaber:in und Admins können das ändern.</p>}
      </Card>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        {budgets.map((b) => {
          const used = committedCents(b);
          const level = budgetLevel(used, b);
          return (
            <Card key={b.scope} title={`Monatslimit: ${scopeTitle[b.scope]} (${b.period})`}>
              <div className="flex flex-wrap items-baseline justify-between gap-1 text-sm">
                <span className="text-xl font-semibold">{formatEuro(used)}</span>
                <span className="text-slate-500">von {formatEuro(b.hardCapCents)}</span>
              </div>
              <div className="mt-2"><Progress value={used} max={Math.max(b.hardCapCents, 1)} tone={level === "ok" ? "brand" : level === "soft" ? "amber" : "red"} /></div>
              <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                Warnung ab {formatEuro(b.softCapCents)} · Stopp bei {formatEuro(b.hardCapCents)}
                {level === "soft" && <Badge tone="amber">Warnlimit erreicht</Badge>}
                {level === "stopped" && <Badge tone="red">Gestoppt</Badge>}
              </p>
              {b.reservedCents > 0 && <p className="mt-1 text-xs text-slate-500">Davon reserviert für laufende Aufträge: {formatEuro(b.reservedCents)}</p>}
              {b.scope === "premium" && <div className="mt-2"><NoticeList notices={premiumBudgetNotices(b)} /></div>}
              {b.scope === "ads" && <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">Noch nicht aktiv: Es werden keine Anzeigen geschaltet.</p>}
              <BudgetForm scope={b.scope} soft={b.softCapCents} hard={b.hardCapCents} canEdit={canEdit} />
            </Card>
          );
        })}
      </div>

      <div className="mt-4">
        <Card title="Premium: App-eigene KI-Leistungen">
          <p className="mb-3 text-sm text-slate-600">Du brauchst keinen eigenen KI-Account? Premium erzeugt Bild und Video mit Ton über PageToPost. Das ist kostenpflichtig, läuft über das eigene Premium-Budget oben und startet nur nach deiner ausdrücklichen Bestätigung. Die Modelle sind in dieser Version ein Mock (Platzhalter).</p>
          <PriceTable services={getPremiumServices()} />
          <p className="mt-3 text-sm"><Link href="/billing#journal" className="font-medium text-brand-700 underline">Premium-Abrechnung ansehen</Link></p>
        </Card>
      </div>
    </>
  );
}
