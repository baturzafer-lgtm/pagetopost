import { Logo } from "@/components/logo";
import Link from "next/link";
import { Button } from "@/components/ui";
import { getPlans } from "@/server/billing/plans";
import { formatEuro } from "@/lib/format";

const steps = [
  { n: "1", title: "Website eingeben", text: "Du gibst die Adresse ein. Wir lesen die Seite." },
  { n: "2", title: "Idee wählen", text: "Du bekommst fertige Ideen für Beiträge." },
  { n: "3", title: "Bild oder Video", text: "Per Klick entsteht dazu ein Bild oder Video mit Ton." },
  { n: "4", title: "Freigeben und posten", text: "Du prüfst alles. Danach posten wir für dich." },
];

const features = [
  ["Nichts ohne dein Ja", "Es wird nur gepostet, was du freigibst."],
  ["Kosten im Griff", "Du legst ein Limit fest. Ist es erreicht, stoppen wir."],
  ["Mit deinem Team", "Lade Kolleginnen und Kollegen ein. Du bestimmst, wer was darf."],
  ["Auf Handy und PC", "Funktioniert im Browser, ohne Installation."],
];

export const dynamic = "force-dynamic";

export default function Landing() {
  const plans = getPlans();
  return (
    <div className="min-h-screen bg-white">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
        <Logo className="text-lg" />
        <nav className="flex items-center gap-2">
          <Button href="/login" variant="secondary">Anmelden</Button>
          <span className="hidden sm:inline-flex"><Button href="/registrieren">Ausprobieren</Button></span>
        </nav>
      </header>

      <section className="bg-gradient-to-b from-brand-50 to-white">
        <div className="mx-auto max-w-3xl px-4 py-14 text-center sm:px-6 sm:py-20">
          <h1 className="text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
            Aus deiner Website werden <span className="bg-gradient-to-r from-brand-600 to-accent bg-clip-text text-transparent">Beiträge</span>.
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-lg text-slate-600">
            Du gibst deine Website ein. Wir machen Ideen, Bilder und Videos daraus. Du gibst frei, wir posten.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3">
            <Link href="/registrieren" className="inline-flex min-h-14 w-full items-center justify-center rounded-2xl bg-brand-600 px-8 text-lg font-semibold text-white shadow-sm hover:bg-brand-700 sm:w-auto">Jetzt kostenlos ausprobieren</Link>
            <Link href="/login" className="text-sm text-slate-600 underline">Ich habe schon ein Konto</Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <h2 className="text-center text-2xl font-semibold">So einfach geht es</h2>
        <ol className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s) => (
            <li key={s.n} className="rounded-2xl border border-slate-200 p-5">
              <span className="grid size-8 place-items-center rounded-full bg-brand-600 text-sm font-bold text-white">{s.n}</span>
              <h3 className="mt-3 font-semibold">{s.title}</h3>
              <p className="mt-1 text-sm text-slate-600">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="bg-slate-50">
        <div className="mx-auto grid max-w-6xl gap-4 px-4 py-14 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
          {features.map(([t, d]) => (
            <div key={t} className="rounded-2xl bg-white p-5 shadow-sm">
              <h3 className="font-semibold">{t}</h3>
              <p className="mt-1 text-sm text-slate-600">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <h2 className="text-center text-2xl font-semibold">Ein Abo, du wählst die Laufzeit</h2>
        <p className="mt-2 text-center text-sm text-slate-600">Zum Ausprobieren ist der Start kostenlos. Preise sind noch Platzhalter.</p>
        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {plans.map((p) => (
            <div key={p.id} className={`rounded-2xl border p-5 ${p.recommended ? "border-brand-500 ring-2 ring-brand-500/20" : "border-slate-200"}`}>
              <h3 className="font-semibold">{p.label}</h3>
              <p className="mt-2 text-2xl font-bold">{formatEuro(p.pricePerMonthCents)}<span className="text-sm font-normal text-slate-500"> / Monat</span></p>
              <ul className="mt-3 space-y-1 text-sm text-slate-600">{p.highlights.map((h) => <li key={h}>✓ {h}</li>)}</ul>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-slate-200 px-4 py-8 text-center text-sm text-slate-500">
        © 2026 PageToPost
      </footer>
    </div>
  );
}
