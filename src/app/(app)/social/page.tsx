import type { Metadata } from "next";
import { connectAllMocksAction, connectMockAction, connectSocialAction, disconnectSocialAction } from "@/app/actions/social";
import Link from "next/link";
import { Badge, Card, PageHeader } from "@/components/ui";
import { formatDate, platformLabel } from "@/lib/format";
import { canEditWorkspace } from "@/server/permissions";
import { requireWorkspace } from "@/server/session";
import { listAccounts } from "@/server/social";
import { getSocialAdapter, PLATFORMS } from "@/server/social/index";

export const metadata: Metadata = { title: "Kanäle verbinden" };

const btn = "inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-sm font-medium";
const primary = `${btn} bg-brand-600 text-white hover:bg-brand-700`;
const secondary = `${btn} border border-slate-300 bg-white text-slate-800 hover:bg-slate-50`;

export default async function SocialPage({ searchParams }: { searchParams: Promise<{ verbunden?: string; fehler?: string }> }) {
  const { workspace, role } = await requireWorkspace();
  const { verbunden, fehler } = await searchParams;
  const canEdit = canEditWorkspace(role);
  const accounts = listAccounts(workspace.id);

  return (
    <>
      <PageHeader title="Kanäle verbinden" description="Hier verbindest du Instagram, Facebook, TikTok, YouTube und X, damit wir für dich posten können." />
      {verbunden && <p role="status" className="mb-4 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{platformLabel[verbunden as keyof typeof platformLabel] ?? verbunden} {verbunden.startsWith("Alle") ? "sind verbunden. Es wird nichts wirklich gepostet." : "wurde verbunden."} <Link href="/pipeline" className="font-semibold underline">Weiter zum Posten</Link></p>}
      {fehler && <p role="alert" className="mb-4 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">{fehler.slice(0, 300)}</p>}
      {canEdit && accounts.length === 0 && (
        <section className="mb-4 rounded-2xl border border-amber-300 bg-amber-50 p-5" data-testid="mock-all">
          <h2 className="text-lg font-semibold text-amber-950">Erst mal ausprobieren?</h2>
          <p className="mt-1 text-sm text-amber-900">Mit Test-Kanälen (Mock) kannst du alles durchspielen. Es wird nichts wirklich veröffentlicht. Echte Kanäle verbindest du danach einzeln.</p>
          <form action={connectAllMocksAction} className="mt-3"><button type="submit" className={`${primary} min-h-12 w-full text-base sm:w-auto`}>Alle Test-Kanäle verbinden</button></form>
        </section>
      )}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {PLATFORMS.map((platform) => {
          const account = accounts.find((a) => a.platform === platform);
          const adapter = getSocialAdapter(platform);
          const cap = adapter.capabilities;
          const configured = adapter.isConfigured();
          const [label, tone] = !account ? (["Nicht verbunden", "gray"] as const) : account.status === "expired" ? (["Abgelaufen", "red"] as const) : account.mode === "sandbox" ? (["Mock", "amber"] as const) : (["Verbunden", "green"] as const);
          return (
            <Card key={platform}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-semibold">{platformLabel[platform]}</h2>
                <Badge tone={tone}>{label}</Badge>
              </div>
              <p className="mt-1 text-sm text-slate-600">{account ? account.handle : "—"}</p>
              {account?.mode === "sandbox" && <p className="mt-1 text-xs text-amber-800">Test-Kanal (Mock): Beiträge werden nur durchgespielt, nichts wird veröffentlicht.</p>}
              {account?.tokenExpiresAt && <p className="mt-1 text-xs text-slate-500">Zugang gültig bis {formatDate(account.tokenExpiresAt)} (wird automatisch erneuert)</p>}
              <p className="mt-2 flex flex-wrap gap-1.5 text-xs text-slate-500">
                {cap.textOnly && <Badge>Text</Badge>}{cap.image && <Badge>Bild</Badge>}{cap.video && <Badge>Video</Badge>}
                <Badge tone={cap.delete ? "gray" : "amber"}>{cap.delete ? "Löschen per API" : "Löschen nur in der App"}</Badge>
              </p>
              {canEdit ? (
                <div className="mt-4 flex flex-wrap gap-2">
                  {configured ? (
                    <form action={connectSocialAction.bind(null, platform)}><button type="submit" className={account && account.mode === "live" && account.status === "connected" ? secondary : primary}>{account?.mode === "live" ? "Neu verbinden" : `Mit ${platformLabel[platform]} verbinden`}</button></form>
                  ) : null}
                  {account?.mode !== "sandbox" && !configured && <p className="w-full text-xs text-slate-500">Echte Verbindung ist noch nicht eingerichtet. Dafür braucht der Betreiber der App Zugangsdaten von {platformLabel[platform]}.</p>}
                  {(!account || account.mode === "sandbox") && (
                    <form action={connectMockAction.bind(null, platform)}><button type="submit" className={configured ? secondary : primary}>{account?.mode === "sandbox" ? "Test-Kanal erneuern" : "Als Test-Kanal verbinden (Mock)"}</button></form>
                  )}
                  {account && <form action={disconnectSocialAction.bind(null, platform)}><button type="submit" className={`${secondary} text-red-700`}>Trennen</button></form>}
                </div>
              ) : (
                <p className="mt-4 text-sm text-slate-500">Nur Inhaber:in und Admins können Kanäle verbinden.</p>
              )}
            </Card>
          );
        })}
      </div>
      <p className="mt-4 rounded-xl border border-dashed border-brand-500/40 bg-brand-50 px-4 py-3 text-sm text-brand-700">Deine Zugänge werden verschlüsselt gespeichert und nie angezeigt.</p>
    </>
  );
}
