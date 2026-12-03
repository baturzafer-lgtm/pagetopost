"use client";

import { useActionState, useRef, useTransition } from "react";
import { deleteKeyAction, saveKeyAction, testKeyAction, updateBudgetAction, type KeyFormState } from "@/app/actions/ai";
import { FormError } from "./auth-forms";
import { inputCls } from "./ui";

const primary = "inline-flex min-h-11 items-center justify-center rounded-xl bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60";
const secondary = "inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium hover:bg-slate-50 disabled:opacity-60";

export function KeyForm({ provider, label, hasKey, canEdit }: { provider: string; label: string; hasKey: boolean; canEdit: boolean }) {
  const [state, action, pending] = useActionState<KeyFormState, FormData>(saveKeyAction, {});
  const ref = useRef<HTMLFormElement>(null);
  if (!canEdit) return null;
  return (
    <form
      ref={ref}
      action={async (fd) => {
        await action(fd);
        ref.current?.reset();
      }}
      className="mt-3 space-y-2"
    >
      <input type="hidden" name="provider" value={provider} />
      <label className="block text-sm font-medium">
        {hasKey ? "Key ersetzen" : `${label}-Key hinterlegen`}
        <input name="key" type="password" autoComplete="off" spellCheck={false} required minLength={8} placeholder="API-Key einfügen" className={`${inputCls} mt-1`} />
      </label>
      <FormError message={state.error} />
      {state.saved && <p role="status" className="text-sm text-emerald-700">Gespeichert (verschlüsselt). Bitte jetzt testen.</p>}
      <button type="submit" disabled={pending} className={primary}>{pending ? "Speichern…" : "Key speichern"}</button>
    </form>
  );
}

export function KeyActions({ provider }: { provider: string }) {
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" disabled={pending} onClick={() => start(() => testKeyAction(provider))} className={secondary}>{pending ? "Teste…" : "Testen"}</button>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (confirm("Key wirklich löschen?")) start(() => deleteKeyAction(provider));
        }}
        className={`${secondary} text-red-700`}
      >
        Löschen
      </button>
    </div>
  );
}

export function BudgetForm({ scope, soft, hard, canEdit }: { scope: "generation" | "ads" | "premium"; soft: number; hard: number; canEdit: boolean }) {
  const [state, action, pending] = useActionState<KeyFormState, FormData>(updateBudgetAction, {});
  const euro = (c: number) => String(c / 100).replace(".", ",");
  if (!canEdit) return null;
  return (
    <form action={action} className="mt-3 space-y-2">
      <input type="hidden" name="scope" value={scope} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block text-xs font-medium text-slate-600">Soft-Cap (Warnung, €)
          <input name="soft" inputMode="decimal" defaultValue={euro(soft)} required className={`${inputCls} mt-1`} />
        </label>
        <label className="block text-xs font-medium text-slate-600">Hard-Cap (Stopp, €)
          <input name="hard" inputMode="decimal" defaultValue={euro(hard)} required className={`${inputCls} mt-1`} />
        </label>
      </div>
      <FormError message={state.error} />
      {state.saved && <p role="status" className="text-sm text-emerald-700">Limits gespeichert.</p>}
      <button type="submit" disabled={pending} className={secondary}>{pending ? "Speichern…" : "Limits speichern"}</button>
    </form>
  );
}
