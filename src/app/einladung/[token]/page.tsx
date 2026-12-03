import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { acceptInviteAction } from "@/app/actions/team";
import { Logo } from "@/components/logo";
import { roleLabel } from "@/lib/format";
import { requireUser } from "@/server/session";
import { getInviteByToken, getMembership } from "@/server/workspaces";

export const metadata: Metadata = { title: "Einladung" };

export default async function InvitePage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ fehler?: string }> }) {
  const { token } = await params;
  const { fehler } = await searchParams;
  const user = await requireUser();
  if (getMembership(user.id)) redirect("/dashboard");
  const found = getInviteByToken(token);
  return (
    <main className="grid min-h-screen place-items-center bg-gradient-to-b from-brand-50 to-white px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center"><Logo className="text-xl" /></div>
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          {found ? (
            <>
              <h1 className="text-xl font-semibold">Einladung zu „{found.workspaceName}“</h1>
              <p className="mt-1 text-sm text-slate-600">Du wirst als <strong>{roleLabel[found.invite.role]}</strong> hinzugefügt. Angemeldet als {user.email}.</p>
              {fehler && <p role="alert" className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">{fehler}</p>}
              <form action={acceptInviteAction.bind(null, token)} className="mt-5">
                <button type="submit" className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-brand-600 text-sm font-medium text-white hover:bg-brand-700">Einladung annehmen</button>
              </form>
            </>
          ) : (
            <>
              <h1 className="text-xl font-semibold">Einladung ungültig</h1>
              <p className="mt-1 text-sm text-slate-600">Der Link ist abgelaufen oder wurde bereits verwendet. Bitte lass dir eine neue Einladung schicken.</p>
              <Link href="/onboarding" className="mt-4 inline-block text-sm font-medium text-brand-700 hover:underline">Eigenes Konto für dein Unternehmen anlegen</Link>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
