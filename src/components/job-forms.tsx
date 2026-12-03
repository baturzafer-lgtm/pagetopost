"use client";

import { useRouter } from "next/navigation";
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
type Kind = "image" | "video";

const kinds: [Kind, string, string][] = [
  ["image", "Bild", "Ein Foto-Motiv für deinen Beitrag"],
  ["video", "Kurzvideo mit Ton", "Ein kurzer Clip mit Musik oder Ton"],
];

export function KindTiles({ kind, onChange }: { kind: Kind; onChange: (k: Kind) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">Was möchtest du erzeugen?</legend>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {kinds.map(([k, title, text]) => (
          <label key={k} className={`flex min-h-14 cursor-pointer items-start gap-2 rounded-xl border p-3 text-sm ${kind === k ? "border-brand-500 bg-brand-50" : "border-slate-200 bg-white"}`}>
            <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => onChange(k)} className="mt-1" />
            <span><strong>{title}</strong><br /><span className="text-slate-600">{text}</span></span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function JobForm({ suggestionId, defaultKind, options, premium }: { suggestionId: string; defaultKind: Kind; options: JobOption[]; premium?: PremiumInfo | null }) {
  const [mode, setMode] = useState<Mode>("own");
  if (!premium?.enabled) return <OwnJobForm suggestionId={suggestionId} defaultKind={defaultKind} options={options} onPremium={null} />;
  return (
    <div className="space-y-3">
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Womit soll es erzeugt werden?</legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {([["own", "Mit meinem KI-Konto", "Die Kosten laufen bei deinem Anbieter. Ohne Konto gibt es Test-Bilder (Mock)."], ["premium", "Mit PageToPost-KI (Premium)", "Kostenpflichtig. Du siehst vorher den Preis und bestätigst."]] as const).map(([m, title, sub]) => (
            <label key={m} className={`flex min-h-14 cursor-pointer items-start gap-2 rounded-xl border p-3 text-sm ${mode === m ? (m === "premium" ? "border-amber-500 bg-amber-50" : "border-brand-500 bg-brand-50") : "border-slate-200 bg-white"}`}>
              <input type="radio" name={`mode-${suggestionId}`} value={m} checked={mode === m} onChange={() => setMode(m)} className="mt-1" />
              <span><strong>{title}</strong><br /><span className="text-slate-600">{sub}</span></span>
            </label>
          ))}
        </div>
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

function OwnJobForm({ suggestionId, defaultKind, options, onPremium }: { suggestionId: string; defaultKind: Kind; options: JobOption[]; onPremium: (() => void) | null }) {
  const router = useRouter();
  const [state, action, pending] = useActionState<JobFormState, FormData>(startJobAction, {});
  const [kind, setKind] = useState<Kind>(defaultKind);
  const [provider, setProvider] = useState(options[0]?.provider ?? "sandbox");
  const available = options.filter((o) => o.kinds[kind]);
  const chosen = available.find((o) => o.provider === provider) ?? available[0];
  const current = chosen?.kinds[kind];
  const sandboxOnly = options.every((o) => o.provider === "sandbox");
  const fallback = onPremium
    ? ownFallbackNotice({ hasRealKey: options.some((o) => o.provider !== "sandbox"), blocked: current?.blocked ?? null, softCapReached: !!current?.warning })
    : null;

  useEffect(() => {
    if (state.started) router.push("/medien");
  }, [state.started, router]);

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="suggestionId" value={suggestionId} />
      <KindTiles kind={kind} onChange={setKind} />
      <input type="hidden" name="provider" value={chosen?.provider ?? "sandbox"} />
      {available.length > 1 && (
        <label className="block text-sm font-medium">Welches KI-Konto?
          <select value={chosen?.provider} onChange={(e) => setProvider(e.target.value as typeof provider)} className={`${inputCls} mt-1`}>
            {available.map((o) => <option key={o.provider} value={o.provider}>{o.label}</option>)}
          </select>
        </label>
      )}
      {sandboxOnly && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">Testmodus: Du bekommst Platzhalter (Mock), keine echte KI. Für echte Bilder und Videos hinterlegst du unter „KI &amp; Kosten“ einen eigenen KI-Key.</p>}
      {current && (
        <p className="text-sm text-slate-700">
          Kosten: <strong>{formatEuro(current.cents)}</strong>{chosen?.provider === "sandbox" ? " (nur simuliert)" : " (Schätzung)"}
          {current.warning && <span className="ml-2 text-amber-700">Danach ist dein Warnlimit erreicht.</span>}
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
      {state.started && <p role="status" className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">Auftrag gestartet. Wir bringen dich zu „Bilder &amp; Videos“.</p>}
      <button type="submit" disabled={pending || !current || !!current.blocked} className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-brand-600 px-6 text-base font-semibold text-white hover:bg-brand-700 disabled:opacity-60 sm:w-auto">
        {pending ? "Wird gestartet…" : "Jetzt erzeugen"}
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
