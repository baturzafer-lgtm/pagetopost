"use client";

import { useActionState } from "react";
import { inviteAction, type InviteState } from "@/app/actions/team";
import { FormError } from "./auth-forms";
import { inputCls } from "./ui";

export function InviteForm({ roles }: { roles: { value: string; label: string }[] }) {
  const [state, action, pending] = useActionState<InviteState, FormData>(inviteAction, {});
  return (
    <form action={action} className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row">
        <input type="email" name="email" required placeholder="E-Mail der Person" aria-label="E-Mail einladen" className={inputCls} />
        <select name="role" aria-label="Rolle" className={`${inputCls} sm:max-w-44`} defaultValue="admin">
          {roles.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
        <button type="submit" disabled={pending} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60">
          {pending ? "Wird erstellt…" : "Einladen"}
        </button>
      </div>
      <FormError message={state.error} />
      {state.ok && <p role="status" className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">Einladung erstellt. Den Link findest du unten bei „Offene Einladungen“ und kannst ihn weitergeben.</p>}
    </form>
  );
}
