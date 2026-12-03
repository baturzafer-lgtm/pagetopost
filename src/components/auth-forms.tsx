"use client";

import { useActionState } from "react";
import { loginAction, registerAction, type FormState } from "@/app/actions/auth";
import { inputCls } from "./ui";

const submitCls =
  "inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-brand-600 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60";

export function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">
      {message}
    </p>
  );
}

export function LoginForm({ callbackUrl }: { callbackUrl: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(loginAction, {});
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="callbackUrl" value={callbackUrl} />
      <label className="block text-sm font-medium">
        E-Mail
        <input type="email" name="email" required autoComplete="email" placeholder="du@firma.de" className={`${inputCls} mt-1`} />
      </label>
      <label className="block text-sm font-medium">
        Passwort
        <input type="password" name="password" required autoComplete="current-password" className={`${inputCls} mt-1`} />
      </label>
      <FormError message={state.error} />
      <button type="submit" disabled={pending} className={submitCls}>
        {pending ? "Anmelden…" : "Anmelden"}
      </button>
    </form>
  );
}

export function RegisterForm({ callbackUrl }: { callbackUrl: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(registerAction, {});
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="callbackUrl" value={callbackUrl} />
      <label className="block text-sm font-medium">
        Name
        <input name="name" required minLength={2} autoComplete="name" className={`${inputCls} mt-1`} />
      </label>
      <label className="block text-sm font-medium">
        E-Mail
        <input type="email" name="email" required autoComplete="email" className={`${inputCls} mt-1`} />
      </label>
      <label className="block text-sm font-medium">
        Passwort (mind. 8 Zeichen)
        <input type="password" name="password" required minLength={8} autoComplete="new-password" className={`${inputCls} mt-1`} />
      </label>
      <FormError message={state.error} />
      <button type="submit" disabled={pending} className={submitCls}>
        {pending ? "Konto wird erstellt…" : "Konto erstellen"}
      </button>
    </form>
  );
}
