import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { logoutAction } from "@/app/actions/auth";
import { OnboardingForm } from "@/components/forms";
import { Logo } from "@/components/logo";
import { requireUser } from "@/server/session";
import { getMembership } from "@/server/workspaces";

export const metadata: Metadata = { title: "Onboarding" };

export default async function OnboardingPage() {
  const user = await requireUser();
  if (getMembership(user.id)) redirect("/dashboard");
  return (
    <main className="min-h-screen bg-gradient-to-b from-brand-50 to-white px-4 py-8">
      <div className="mx-auto max-w-xl">
        <div className="mb-6 text-center"><Logo className="text-xl" /></div>
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h1 className="text-2xl font-semibold tracking-tight">Hallo {user.name.split(" ")[0]}! Welche Website sollen wir lesen?</h1>
          <p className="mt-1 text-sm text-slate-600">Daraus machen wir Ideen für deine Beiträge. Mehr brauchst du jetzt nicht.</p>
          <ol className="mt-4 grid grid-cols-3 gap-2 text-center text-xs text-slate-600" aria-label="So geht es weiter">
            {["Website lesen", "Idee wählen", "Bild oder Video, posten"].map((t, i) => (
              <li key={t} className="rounded-xl bg-slate-50 px-2 py-2"><span className="mx-auto mb-1 grid size-6 place-items-center rounded-full bg-brand-600 text-xs font-bold text-white">{i + 1}</span>{t}</li>
            ))}
          </ol>
          <div className="mt-5"><OnboardingForm /></div>
        </div>
        <form action={logoutAction} className="mt-4 text-center">
          <button type="submit" className="text-sm text-slate-500 hover:underline">Mit einem anderen Konto anmelden</button>
        </form>
      </div>
    </main>
  );
}
