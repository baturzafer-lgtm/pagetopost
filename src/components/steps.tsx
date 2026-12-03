import Link from "next/link";
import type { NextStep } from "@/lib/progress";

/** Vier Schritte mit Haken; der aktuelle Schritt ist hervorgehoben. */
export function StepBar({ steps, current }: { steps: NextStep["steps"]; current: NextStep["current"] }) {
  return (
    <ol className="grid grid-cols-4 gap-1.5 text-center" aria-label="Deine Schritte">
      {steps.map((s) => {
        const active = current === s.n;
        return (
          <li key={s.n} aria-current={active ? "step" : undefined} className="flex flex-col items-center gap-1">
            <span className={`grid size-9 place-items-center rounded-full text-sm font-bold ${s.done ? "bg-emerald-600 text-white" : active ? "bg-brand-600 text-white ring-4 ring-brand-100" : "bg-slate-200 text-slate-600"}`}>
              {s.done ? <span aria-label="erledigt">✓</span> : s.n}
            </span>
            <span className={`text-[11px] leading-tight sm:text-xs ${active ? "font-semibold text-slate-900" : "text-slate-600"}`}>{s.label}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** Der eine nächste Schritt mit großem Button. */
export function NextStepCard({ next }: { next: NextStep }) {
  return (
    <section aria-labelledby="next-step" className="rounded-2xl border border-brand-200 bg-gradient-to-b from-brand-50 to-white p-5 shadow-sm sm:p-6" data-testid="next-step">
      <StepBar steps={next.steps} current={next.current} />
      <h2 id="next-step" className="mt-5 text-xl font-semibold tracking-tight">{next.title}</h2>
      <p className="mt-1 text-sm text-slate-600">{next.text}</p>
      <Link href={next.href} className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-brand-600 px-6 text-base font-semibold text-white hover:bg-brand-700 sm:w-auto">{next.cta} →</Link>
    </section>
  );
}

/** Kleine Orientierung oben auf den Arbeitsseiten. */
export function StepHint({ step, text }: { step: 1 | 2 | 3 | 4; text: string }) {
  return (
    <p className="mb-4 flex items-start gap-2 rounded-xl bg-brand-50 px-3 py-2.5 text-sm text-brand-900" data-testid="step-hint">
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-600 text-xs font-bold text-white">{step}</span>
      <span>{text}</span>
    </p>
  );
}
