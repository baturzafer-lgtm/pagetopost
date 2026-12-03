"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { startPremiumAction, type PremiumFormState } from "@/app/actions/premium";
import { formatEuro } from "@/lib/format";
import { checkSpend, committedCents } from "@/server/budget-logic";
import { orderTotal, premiumBudgetNotices, projectedPremiumNotices } from "@/server/premium/logic";
import type { PremiumInfo } from "@/server/premium/orders";
import { FormError } from "./auth-forms";
import { NoticeList, PriceTable } from "./premium-ui";
import { inputCls } from "./ui";

const primary = "inline-flex min-h-12 items-center justify-center rounded-xl bg-amber-600 px-4 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60";
const secondary = "inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50";

export function PremiumPanel({ suggestionId, defaultKind, premium }: { suggestionId: string; defaultKind: "image" | "video"; premium: PremiumInfo }) {
  const [state, action, pending] = useActionState<PremiumFormState, FormData>(startPremiumAction, {});
  const firstOf = (k: "image" | "video") => premium.services.find((s) => s.kind === k)?.id ?? premium.services[0].id;
  const [serviceId, setServiceId] = useState(firstOf(defaultKind));
  const [quantity, setQuantity] = useState(1);
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();

  const service = premium.services.find((s) => s.id === serviceId)!;
  const qty = Math.min(quantity, service.maxQuantity);
  const total = orderTotal(service.unitCents, qty);
  const used = committedCents(premium.budget);
  const decision = checkSpend(premium.budget, total);
  const projected = projectedPremiumNotices(premium.budget, total);

  useEffect(() => {
    if (!state.started) return;
    dialog.current?.close();
    router.push("/medien");
  }, [state.started, router]);

  return (
    <div className="space-y-3" data-testid="premium-panel">
      <NoticeList notices={premiumBudgetNotices(premium.budget)} />
      <details className="rounded-xl border border-slate-200 p-3 text-sm">
        <summary className="min-h-8 cursor-pointer font-medium text-brand-700">Leistungen und Preise</summary>
        <div className="mt-2"><PriceTable services={premium.services} /></div>
      </details>

      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold">Was möchtest du bestellen?</legend>
        {premium.services.map((s) => (
          <label key={s.id} className={`flex min-h-11 cursor-pointer items-start gap-2 rounded-xl border p-3 text-sm ${serviceId === s.id ? "border-amber-500 bg-amber-50" : "border-slate-200"}`}>
            <input type="radio" name="premium-service" value={s.id} checked={serviceId === s.id} onChange={() => { setServiceId(s.id); setQuantity(1); }} className="mt-1" />
            <span className="flex-1"><strong>{s.label}</strong><br /><span className="text-slate-600">{s.scope} · {s.quality}</span></span>
            <span className="whitespace-nowrap font-semibold">{formatEuro(s.unitCents)}</span>
          </label>
        ))}
      </fieldset>
      {service.maxQuantity > 1 && (
        <label className="block text-sm font-medium">Anzahl
          <select value={qty} onChange={(e) => setQuantity(Number(e.target.value))} className={`${inputCls} mt-1`}>
            {Array.from({ length: service.maxQuantity }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      )}
      <p className="text-sm">Gesamtpreis: <strong data-testid="premium-total">{formatEuro(total)}</strong> <span className="text-slate-500">(Mock-Modell, Platzhalter)</span></p>

      {!premium.canOrder && <p role="status" className="rounded-xl bg-slate-100 px-3 py-2 text-sm text-slate-700">Kostenpflichtige Premium-Aufträge können nur Inhaber:in und Admins bestätigen.</p>}
      {state.started && (
        <p role="status" className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          Premium-Auftrag ({formatEuro(state.totalCents ?? 0)}) gestartet. Berechnet wird erst, wenn es geliefert ist. <Link href="/medien" className="font-medium underline">Zu Medien</Link> · <Link href="/billing#journal" className="font-medium underline">Zum Journal</Link>
        </p>
      )}
      <button type="button" disabled={!premium.canOrder} onClick={() => dialog.current?.showModal()} className={primary}>Weiter zur Bestätigung</button>

      <dialog ref={dialog} aria-labelledby={`pm-title-${suggestionId}`} className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-slate-200 p-0 shadow-xl backdrop:bg-slate-900/50">
        <form action={action} className="space-y-3 p-5">
          <h3 id={`pm-title-${suggestionId}`} className="text-lg font-semibold">Kostenpflichtig beauftragen?</h3>
          <p className="text-sm text-slate-600">Bitte prüfe Umfang und Preis. Gestartet wird erst nach deinem Klick auf „Kostenpflichtig beauftragen“.</p>
          <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 text-sm" data-testid="premium-confirm">
            <Row k="Leistung" v={service.label} />
            <Row k="Umfang" v={qty > 1 ? `${qty} × ${service.scope}` : service.scope} />
            <Row k="Qualität / Modell" v={`${service.quality} · ${service.model}`} />
            <Row k="Einzelpreis" v={formatEuro(service.unitCents)} />
            <Row k="Anzahl" v={String(qty)} />
            <Row k="Gesamtsumme" v={formatEuro(total)} strong />
            <Row k="Premium-Budget" v={premium.budget.hardCapCents > 0 ? `${formatEuro(used)} von ${formatEuro(premium.budget.hardCapCents)} verbraucht, danach ${formatEuro(used + total)}` : "Kein Limit festgelegt"} />
          </dl>
          <NoticeList notices={projected} />
          {!decision.allowed && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">Dieser Auftrag kann nicht gestartet werden. Passe das Premium-Limit unter „KI &amp; Budgets“ an oder wähle weniger.</p>}
          <FormError message={state.error} />
          <input type="hidden" name="suggestionId" value={suggestionId} />
          <input type="hidden" name="serviceId" value={service.id} />
          <input type="hidden" name="quantity" value={qty} />
          <input type="hidden" name="confirmedTotalCents" value={total} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => dialog.current?.close()} className={secondary}>Abbrechen</button>
            <button type="submit" name="acknowledged" value="true" disabled={pending || !decision.allowed} className={primary}>{pending ? "Wird beauftragt…" : "Kostenpflichtig beauftragen"}</button>
          </div>
        </form>
      </dialog>
    </div>
  );
}

function Row({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <div className="flex flex-wrap justify-between gap-x-4 px-3 py-2">
      <dt className="text-slate-500">{k}</dt>
      <dd className={strong ? "text-base font-bold" : "text-right font-medium"}>{v}</dd>
    </div>
  );
}
