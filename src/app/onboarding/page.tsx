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
          <h1 className="text-xl font-semibold">Hallo {user.name.split(" ")[0]}, wie lautet die Adresse deiner Homepage?</h1>
          <p className="mt-1 text-sm text-slate-600">Wir lesen die öffentliche Seite aus und erstellen daraus Vorschläge für deine Social-Kanäle. Das dauert wenige Sekunden.</p>
          <div className="mt-5"><OnboardingForm /></div>
        </div>
        <form action={logoutAction} className="mt-4 text-center">
          <button type="submit" className="text-sm text-slate-500 hover:underline">Mit einem anderen Konto anmelden</button>
        </form>
      </div>
    </main>
  );
}
