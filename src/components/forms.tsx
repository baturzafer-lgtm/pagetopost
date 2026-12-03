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
      <label className="block text-sm font-medium">Name deines Workspace
        <input name="workspaceName" required minLength={2} maxLength={80} placeholder="z. B. Café Sonnenschein" className={`${inputCls} mt-1`} />
      </label>
      <label className="block text-sm font-medium">Homepage-URL
        <input name="url" required inputMode="url" placeholder="https://www.deine-seite.de" className={`${inputCls} mt-1`} />
      </label>
      <StyleFields initial={{ mode: "auto", tonality: "", people: "", rooms: "" }} />
      <FormError message={state.error} />
      <button type="submit" disabled={pending} className={`${primary} w-full`}>{pending ? "Seite wird gelesen…" : "Workspace anlegen & Homepage analysieren"}</button>
    </form>
  );
}

export function ImportForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(importSourceAction, {});
  return (
    <form action={action} className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row">
        <input name="url" required inputMode="url" placeholder="https://www.deine-seite.de" aria-label="Homepage-URL" className={inputCls} />
        <button type="submit" disabled={pending} className={primary}>{pending ? "Wird gelesen…" : "Importieren"}</button>
      </div>
      <FormError message={state.error} />
    </form>
  );
}

export function SettingsForm({ name, style, canEdit }: { name: string; style: StyleCriteria; canEdit: boolean }) {
  const [state, action, pending] = useActionState<FormState & { saved?: boolean }, FormData>(updateSettingsAction, {});
  return (
    <form action={action} className="space-y-4">
      <fieldset disabled={!canEdit} className="space-y-4">
        <label className="block text-sm font-medium">Workspace-Name
          <input name="name" defaultValue={name} required minLength={2} maxLength={80} className={`${inputCls} mt-1`} />
        </label>
        <StyleFields initial={style} />
      </fieldset>
      <FormError message={state.error} />
      {state.saved && <p role="status" className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">Gespeichert. Neue Vorschläge nutzen diesen Stil.</p>}
      {canEdit ? <button type="submit" disabled={pending} className={primary}>{pending ? "Speichern…" : "Speichern"}</button> : <p className="text-sm text-slate-500">Nur Inhaber:in und Admins können Einstellungen ändern.</p>}
    </form>
  );
}
