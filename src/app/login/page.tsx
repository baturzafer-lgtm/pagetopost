import type { Metadata } from "next";
import { Logo } from "@/components/logo";
import { Button, Notice, inputCls } from "@/components/ui";

export const metadata: Metadata = { title: "Anmelden" };

export default function LoginPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-gradient-to-b from-brand-50 to-white px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center"><Logo className="text-xl" /></div>
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h1 className="text-xl font-semibold">Willkommen zurück</h1>
          <p className="mt-1 text-sm text-slate-600">Melde dich bei deinem Workspace an.</p>
          <form className="mt-5 space-y-3" action="/dashboard">
            <label className="block text-sm font-medium">E-Mail
              <input type="email" name="email" autoComplete="email" placeholder="du@firma.de" className={`${inputCls} mt-1`} />
            </label>
            <label className="block text-sm font-medium">Passwort
              <input type="password" name="password" autoComplete="current-password" className={`${inputCls} mt-1`} />
            </label>
            <button type="submit" className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-brand-600 text-sm font-medium text-white hover:bg-brand-700">Anmelden (Demo)</button>
          </form>
          <div className="my-4 flex items-center gap-3 text-xs text-slate-400"><span className="h-px flex-1 bg-slate-200" />oder<span className="h-px flex-1 bg-slate-200" /></div>
          <div className="grid grid-cols-1 gap-2">
            <Button variant="secondary" disabled>Mit Google fortfahren</Button>
            <Button variant="secondary" disabled>Mit Apple fortfahren</Button>
          </div>
          <div className="mt-4"><Notice>Auth ist noch ein Stub: Google/Apple/E-Mail folgen im nächsten Schritt.</Notice></div>
        </div>
        <p className="mt-4 text-center text-sm text-slate-600">Noch kein Konto? <a href="/onboarding" className="font-medium text-brand-700 hover:underline">Jetzt starten</a></p>
      </div>
    </main>
  );
}
