import { Logo } from "@/components/logo";
import { Button } from "@/components/ui";
import { getPlans } from "@/server/billing/plans";
import { formatEuro } from "@/lib/format";

const steps = [
  { n: "1", title: "Homepage eingeben", text: "Wir lesen Texte, Meta-Daten und Bilder deiner öffentlichen Seite aus." },
  { n: "2", title: "Vorschläge erhalten", text: "Post-Texte, Bild- und Videoideen – im Stil deiner Marke oder nach Auto-Vorschlag." },
  { n: "3", title: "Mit eigener KI erzeugen", text: "Bilder und Videos mit Ton entstehen über deine eigenen API-Keys, mit Budget-Limit." },
  { n: "4", title: "Freigeben & posten", text: "Entwurf prüfen, freigeben, sofort oder geplant auf Instagram, Facebook und TikTok posten." },
];

const features = [
  ["Eigene KI-Keys", "Du zahlst KI-Kosten direkt bei deinem Anbieter – wir verdienen nur am Abo."],
  ["Budget-Schutz", "Soft-Cap warnt, Hard-Cap stoppt Generierung automatisch."],
  ["Team & Rollen", "Inhaber:in, Admins und Redaktion arbeiten gemeinsam im Workspace."],
  ["Handy & PC", "Responsive Web-App, die sich wie eine App anfühlt."],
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
          <span className="hidden sm:inline-flex"><Button href="/registrieren">Kostenlos starten</Button></span>
        </nav>
      </header>

      <section className="bg-gradient-to-b from-brand-50 to-white">
        <div className="mx-auto max-w-4xl px-4 py-16 text-center sm:px-6 sm:py-24">
          <p className="mb-4 inline-block rounded-full bg-white px-3 py-1 text-xs font-medium text-brand-700 shadow-sm">
            Von der Homepage zum fertigen Social-Post
          </p>
          <h1 className="text-4xl font-bold tracking-tight text-slate-900 sm:text-6xl">
            Aus deiner Seite werden <span className="bg-gradient-to-r from-brand-600 to-accent bg-clip-text text-transparent">Posts</span>.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-slate-600">
            PageToPost liest deine Homepage, schlägt passende Inhalte vor, erzeugt Bilder und Videos mit deiner eigenen KI und postet nach deiner Freigabe automatisch.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button href="/registrieren">Homepage-URL eingeben</Button>
            <Button href="/login" variant="secondary">Anmelden</Button>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <h2 className="text-center text-2xl font-semibold">So funktioniert PageToPost</h2>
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
        <h2 className="text-center text-2xl font-semibold">Ein Abo, klare Laufzeiten</h2>
        <p className="mt-2 text-center text-sm text-slate-600">Platzhalterpreise – KI-Kosten zahlst du direkt bei deinem KI-Anbieter.</p>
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
        © 2026 PageToPost · Von der Homepage zum Post
      </footer>
    </div>
  );
}
