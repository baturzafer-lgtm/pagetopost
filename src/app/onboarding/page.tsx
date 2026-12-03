import type { Metadata } from "next";
import { Logo } from "@/components/logo";
import { Notice, inputCls } from "@/components/ui";

export const metadata: Metadata = { title: "Onboarding" };

const steps = ["Homepage", "Stil", "KI-Keys", "Kanäle"];

export default function OnboardingPage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-brand-50 to-white px-4 py-8">
      <div className="mx-auto max-w-xl">
        <div className="mb-6 text-center"><Logo className="text-xl" /></div>
        <ol className="mb-6 flex items-center justify-center gap-2 text-xs">
          {steps.map((s, i) => (
            <li key={s} className={`rounded-full px-3 py-1 font-medium ${i === 0 ? "bg-brand-600 text-white" : "bg-white text-slate-500"}`}>{i + 1}. {s}</li>
          ))}
        </ol>
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h1 className="text-xl font-semibold">Wie lautet die Adresse deiner Homepage?</h1>
          <p className="mt-1 text-sm text-slate-600">Wir lesen öffentliche Seiten aus und erstellen daraus Vorschläge für deine Social-Kanäle.</p>
          <form className="mt-5 space-y-4" action="/quellen">
            <label className="block text-sm font-medium">Homepage-URL
              <input type="url" name="url" required placeholder="https://www.deine-seite.de" className={`${inputCls} mt-1`} />
            </label>
            <fieldset>
              <legend className="text-sm font-medium">Stil der Inhalte</legend>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="flex items-start gap-2 rounded-xl border border-slate-200 p-3 text-sm has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
                  <input type="radio" name="style" value="auto" defaultChecked className="mt-1" />
                  <span><strong>App entscheidet</strong><br /><span className="text-slate-600">Vorschlag aus Seite und Branche.</span></span>
                </label>
                <label className="flex items-start gap-2 rounded-xl border border-slate-200 p-3 text-sm has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
                  <input type="radio" name="style" value="manual" className="mt-1" />
                  <span><strong>Selbst festlegen</strong><br /><span className="text-slate-600">Personen, Räume, Tonalität.</span></span>
                </label>
              </div>
            </fieldset>
            <button type="submit" className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-brand-600 text-sm font-medium text-white hover:bg-brand-700">Homepage analysieren</button>
          </form>
          <div className="mt-4"><Notice>Der Crawler ist noch nicht angebunden – die Eingabe führt in die Demo-Ansicht.</Notice></div>
        </div>
      </div>
    </main>
  );
}
