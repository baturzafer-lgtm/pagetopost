"use client";

import { useActionState } from "react";
import { importSourceAction, onboardingAction, updateSettingsAction } from "@/app/actions/content";
import type { FormState } from "@/app/actions/auth";
import type { StyleCriteria } from "@/lib/types";
import { FormError } from "./auth-forms";
import { StyleFields } from "./style-fields";
import { inputCls } from "./ui";

const primary = "inline-flex min-h-11 items-center justify-center rounded-xl bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60";

export function OnboardingForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(onboardingAction, {});
  return (
    <form action={action} className="space-y-4">
      <label className="block text-sm font-medium">Adresse deiner Website
        <input name="url" required autoFocus inputMode="url" autoCapitalize="none" autoCorrect="off" placeholder="www.deine-seite.at" className={`${inputCls} mt-1 min-h-12 text-base`} />
        <span className="mt-1 block text-xs font-normal text-slate-500">Zum Beispiel www.cafe-sonnenschein.at. Wir lesen nur, was jeder im Internet sehen kann.</span>
      </label>
      <label className="block text-sm font-medium">Name deines Unternehmens <span className="font-normal text-slate-500">(freiwillig)</span>
        <input name="workspaceName" maxLength={80} placeholder="z. B. Café Sonnenschein" className={`${inputCls} mt-1`} />
      </label>
      <details className="rounded-xl border border-slate-200 px-3 py-2 text-sm">
        <summary className="min-h-9 cursor-pointer font-medium text-brand-700">Schreibstil festlegen (freiwillig)</summary>
        <p className="mt-1 text-xs text-slate-500">Du musst nichts einstellen. Ohne Angabe erkennen wir den Stil an deiner Website.</p>
        <div className="mt-3"><StyleFields initial={{ mode: "auto", tonality: "", people: "", rooms: "" }} /></div>
      </details>
      <FormError message={state.error} />
      <button type="submit" disabled={pending} className={`${primary} min-h-12 w-full text-base`}>{pending ? "Wir lesen deine Website…" : "Los geht’s: Website lesen"}</button>
      {pending && <p role="status" className="text-center text-sm text-slate-600">Das dauert nur wenige Sekunden. Bitte nicht schließen.</p>}
    </form>
  );
}

export function ImportForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(importSourceAction, {});
  return (
    <form action={action} className="space-y-3">
      <label className="block text-sm font-medium" htmlFor="import-url">Adresse der Website</label>
      <div className="flex flex-col gap-3 sm:flex-row">
        <input id="import-url" name="url" required inputMode="url" autoCapitalize="none" autoCorrect="off" placeholder="www.deine-seite.at" className={`${inputCls} min-h-12 text-base`} />
        <button type="submit" disabled={pending} className={`${primary} min-h-12 px-6 text-base`}>{pending ? "Wird gelesen…" : "Website lesen"}</button>
      </div>
      {pending && <p role="status" className="text-sm text-slate-600">Das dauert nur wenige Sekunden.</p>}
      <FormError message={state.error} />
    </form>
  );
}

export function SettingsForm({ name, style, canEdit }: { name: string; style: StyleCriteria; canEdit: boolean }) {
  const [state, action, pending] = useActionState<FormState & { saved?: boolean }, FormData>(updateSettingsAction, {});
  return (
    <form action={action} className="space-y-4">
      <fieldset disabled={!canEdit} className="space-y-4">
        <label className="block text-sm font-medium">Name deines Unternehmens
          <input name="name" defaultValue={name} required minLength={2} maxLength={80} className={`${inputCls} mt-1`} />
        </label>
        <StyleFields initial={style} />
      </fieldset>
      <FormError message={state.error} />
      {state.saved && <p role="status" className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">Gespeichert. Neue Ideen nutzen diesen Stil.</p>}
      {canEdit ? <button type="submit" disabled={pending} className={primary}>{pending ? "Speichern…" : "Speichern"}</button> : <p className="text-sm text-slate-500">Nur Inhaber:in und Admins können Einstellungen ändern.</p>}
    </form>
  );
}
