"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { logoutAction } from "@/app/actions/auth";
import { Logo } from "./logo";

const items = [
  { href: "/dashboard", label: "Start", short: "Start", icon: "▦", primary: true },
  { href: "/quellen", label: "1 · Meine Website", short: "Website", icon: "🌐", primary: true },
  { href: "/vorschlaege", label: "2 · Ideen", short: "Ideen", icon: "✨", primary: true },
  { href: "/medien", label: "3 · Bilder & Videos", short: "Medien", icon: "🖼️", primary: true },
  { href: "/pipeline", label: "4 · Freigeben & posten", short: "Posten", icon: "📤", primary: true },
  { href: "/social", label: "Kanäle verbinden", short: "Kanäle", icon: "🔗" },
  { href: "/ki-keys", label: "KI & Kosten", short: "KI", icon: "🔑" },
  { href: "/billing", label: "Abo", short: "Abo", icon: "💳" },
  { href: "/team", label: "Team", short: "Team", icon: "👥" },
  { href: "/settings", label: "Einstellungen", short: "Einstellungen", icon: "⚙️" },
];

function useActive() {
  const pathname = usePathname();
  return (href: string) => pathname === href || pathname.startsWith(`${href}/`);
}

export function Sidebar({ workspaceName, userName }: { workspaceName: string; userName: string }) {
  const isActive = useActive();
  return (
    <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-slate-200 bg-white p-4 lg:flex">
      <Logo href="/dashboard" className="px-2 py-2 text-lg" />
      <p className="mt-4 truncate rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">Unternehmen: <strong>{workspaceName}</strong></p>
      <nav className="mt-4 flex flex-1 flex-col gap-1" aria-label="Hauptnavigation">
        {items.map((i) => (
          <Link
            key={i.href}
            href={i.href}
            aria-current={isActive(i.href) ? "page" : undefined}
            className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium ${
              isActive(i.href) ? "bg-brand-50 text-brand-700" : "text-slate-700 hover:bg-slate-50"
            }`}
          >
            <span aria-hidden className="w-5 text-center">{i.icon}</span>
            {i.label}
          </Link>
        ))}
      </nav>
      <form action={logoutAction}>
        <p className="truncate px-3 pb-1 text-xs text-slate-500">{userName}</p>
        <button type="submit" className="w-full rounded-xl px-3 py-2 text-left text-sm text-slate-500 hover:bg-slate-50">Abmelden</button>
      </form>
    </aside>
  );
}

export function MobileNav({ workspaceName }: { workspaceName: string }) {
  const isActive = useActive();
  const [open, setOpen] = useState(false);
  const secondary = items.filter((i) => !i.primary);
  return (
    <>
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur lg:hidden">
        <Logo href="/dashboard" />
        <span className="max-w-[45%] truncate text-xs text-slate-500">{workspaceName}</span>
      </header>
      {open && (
        <div className="fixed inset-0 z-30 lg:hidden" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-black/30" />
          <div
            className="absolute inset-x-0 bottom-16 rounded-t-2xl bg-white p-3 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {secondary.map((i) => (
              <Link
                key={i.href}
                href={i.href}
                onClick={() => setOpen(false)}
                className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium ${isActive(i.href) ? "bg-brand-50 text-brand-700" : "text-slate-700"}`}
              >
                <span aria-hidden className="w-5 text-center">{i.icon}</span>{i.label}
              </Link>
            ))}
            <form action={logoutAction}>
              <button type="submit" className="block w-full rounded-xl px-3 py-3 text-left text-sm text-slate-500">Abmelden</button>
            </form>
          </div>
        </div>
      )}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden"
        aria-label="Hauptnavigation mobil"
      >
        {items.filter((i) => i.primary).map((i) => (
          <Link
            key={i.href}
            href={i.href}
            aria-current={isActive(i.href) ? "page" : undefined}
            className={`flex min-h-16 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${isActive(i.href) ? "text-brand-700" : "text-slate-500"}`}
          >
            <span aria-hidden className="text-lg leading-none">{i.icon}</span>
            {i.short}
          </Link>
        ))}
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="flex min-h-16 flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-slate-500"
        >
          <span aria-hidden className="text-lg leading-none">☰</span>
          Mehr
        </button>
      </nav>
    </>
  );
}
