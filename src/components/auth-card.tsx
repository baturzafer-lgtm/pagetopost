import type { ReactNode } from "react";
import { oauthLoginAction } from "@/app/actions/auth";
import { OAUTH_PROVIDERS } from "@/auth";
import { Logo } from "./logo";

export function AuthCard({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer: ReactNode }) {
  return (
    <main className="grid min-h-screen place-items-center bg-gradient-to-b from-brand-50 to-white px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <Logo className="text-xl" />
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h1 className="text-xl font-semibold">{title}</h1>
          <p className="mt-1 text-sm text-slate-600">{subtitle}</p>
          <div className="mt-5">{children}</div>
        </div>
        <p className="mt-4 text-center text-sm text-slate-600">{footer}</p>
      </div>
    </main>
  );
}

const btn = "inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-800 hover:bg-slate-50";

export function OAuthButtons({ callbackUrl }: { callbackUrl: string }) {
  return (
    <>
      <div className="my-4 flex items-center gap-3 text-xs text-slate-400">
        <span className="h-px flex-1 bg-slate-200" />oder<span className="h-px flex-1 bg-slate-200" />
      </div>
      <div className="grid grid-cols-1 gap-2">
        {OAUTH_PROVIDERS.map((p) =>
          p.enabled ? (
            <form key={p.id} action={oauthLoginAction.bind(null, p.id, callbackUrl)}>
              <button type="submit" className={btn}>Mit {p.label} fortfahren</button>
            </form>
          ) : (
            <button key={p.id} type="button" disabled title="Nicht konfiguriert (siehe .env.example)" className={`${btn} cursor-not-allowed opacity-50`}>
              Mit {p.label} fortfahren (nicht konfiguriert)
            </button>
          ),
        )}
      </div>
    </>
  );
}
