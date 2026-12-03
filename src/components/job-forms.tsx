"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { startJobAction, type JobFormState } from "@/app/actions/ai";
import { formatEuro } from "@/lib/format";
import type { JobOption } from "@/server/jobs";
import { SWITCH_TO_PREMIUM_NOTICE, ownFallbackNotice } from "@/server/premium/logic";
import type { PremiumInfo } from "@/server/premium/orders";
import { FormError } from "./auth-forms";
import { PremiumPanel } from "./premium-order";
import { NoticeBox } from "./premium-ui";
import { inputCls } from "./ui";

type Mode = "own" | "premium";

export function JobForm({ suggestionId, defaultKind, options, premium }: { suggestionId: string; defaultKind: "image" | "video"; options: JobOption[]; premium?: PremiumInfo | null }) {
  const [mode, setMode] = useState<Mode>("own");
  if (!premium?.enabled) return <OwnJobForm suggestionId={suggestionId} defaultKind={defaultKind} options={options} onPremium={null} />;
  return (
    <div className="space-y-3">
      <fieldset className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <legend className="sr-only">Womit soll erzeugt werden?</legend>
        {([["own", "Meine eigenen KI-Accounts", "Kosten laufen bei deinem Anbieter"], ["premium", "App-eigene KI-Leistungen (Premium)", "Kostenpflichtig, mit Bestätigung"]] as const).map(([m, title, sub]) => (
          <label key={m} className={`flex min-h-11 cursor-pointer items-start gap-2 rounded-xl border p-3 text-sm ${mode === m ? (m === "premium" ? "border-amber-500 bg-amber-50" : "border-brand-500 bg-brand-50") : "border-slate-200"}`}>
            <input type="radio" name={`mode-${suggestionId}`} value={m} checked={mode === m} onChange={() => setMode(m)} className="mt-1" />
            <span><strong>{title}</strong><br /><span className="text-slate-600">{sub}</span></span>
          </label>
        ))}
      </fieldset>
      {mode === "premium" ? (
        <>
          <NoticeBox notice={SWITCH_TO_PREMIUM_NOTICE} />
          <PremiumPanel suggestionId={suggestionId} defaultKind={defaultKind} premium={premium} />
        </>
      ) : (
        <OwnJobForm suggestionId={suggestionId} defaultKind={defaultKind} options={options} onPremium={() => setMode("premium")} />
      )}
    </div>
  );
}

function OwnJobForm({ suggestionId, defaultKind, options, onPremium }: { suggestionId: string; defaultKind: "image" | "video"; options: JobOption[]; onPremium: (() => void) | null }) {
  const [state, action, pending] = useActionState<JobFormState, FormData>(startJobAction, {});
  const [kind, setKind] = useState<"image" | "video">(defaultKind);
  const [provider, setProvider] = useState(options[0]?.provider ?? "sandbox");
  const current = options.find((o) => o.provider === provider)?.kinds[kind];
  const available = options.filter((o) => o.kinds[kind]);
  const fallback = onPremium
    ? ownFallbackNotice({ hasRealKey: options.some((o) => o.provider !== "sandbox"), blocked: current?.blocked ?? null, softCapReached: !!current?.warning })
    : null;

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="suggestionId" value={suggestionId} />
      <fieldset className="flex gap-4 text-sm">
        <legend className="sr-only">Medienart</legend>
        {(["image", "video"] as const).map((k) => (
          <label key={k} className="flex min-h-11 items-center gap-2">
            <input
              type="radio"
              name="kind"
              value={k}
              checked={kind === k}
              onChange={() => {
                setKind(k);
                if (!options.find((o) => o.provider === provider)?.kinds[k]) setProvider(options.find((o) => o.kinds[k])?.provider ?? "sandbox");
              }}
            />
            {k === "image" ? "Bild" : "Kurzvideo mit Ton"}
          </label>
        ))}
      </fieldset>
      <label className="block text-sm font-medium">Anbieter
        <select name="provider" value={provider} onChange={(e) => setProvider(e.target.value as typeof provider)} className={`${inputCls} mt-1`}>
          {available.map((o) => (
            <option key={o.provider} value={o.provider}>{o.label}</option>
          ))}
        </select>
      </label>
      {current && (
        <p className="text-sm text-slate-600">
          Geschätzte Kosten: <strong>{formatEuro(current.cents)}</strong>{provider === "sandbox" && " (simuliert)"}
          {current.warning && <span className="ml-2 text-amber-700">Achtung: Danach ist das Soft-Cap erreicht.</span>}
        </p>
      )}
      {current?.blocked && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">{current.blocked}</p>}
      {fallback && onPremium && (
        <div className="space-y-2">
          <NoticeBox notice={fallback} />
          <button type="button" onClick={onPremium} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-amber-400 bg-white px-4 text-sm font-medium text-amber-900 hover:bg-amber-50">Premium ansehen (kostenpflichtig)</button>
        </div>
      )}
      <FormError message={state.error} />
      {state.started && (
        <p role="status" className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          Auftrag gestartet. {state.warning && "Soft-Cap erreicht. "}<Link href="/medien" className="font-medium underline">Zu Medien</Link>
        </p>
      )}
      <button type="submit" disabled={pending || !current || !!current.blocked} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60">
        {pending ? "Starte…" : "Erzeugen"}
      </button>
    </form>
  );
}

/** Aktualisiert die Seite, solange Jobs laufen. */
export function AutoRefresh({ active }: { active: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(t);
  }, [active, router]);
  return null;
}
