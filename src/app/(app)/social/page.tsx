import type { Metadata } from "next";
import { Badge, Button, Card, Notice, PageHeader } from "@/components/ui";
import { requireWorkspace } from "@/server/session";
import { store } from "@/lib/store";
import { platformLabel } from "@/lib/format";

export const metadata: Metadata = { title: "Social Accounts" };

const status = { connected: ["Verbunden", "green"], sandbox: ["Sandbox", "amber"], expired: ["Abgelaufen", "red"], disconnected: ["Nicht verbunden", "gray"] } as const;

export default async function SocialPage() {
  await requireWorkspace();
  return (
    <>
      <PageHeader title="Social Accounts" description="Kanäle für das Veröffentlichen. MVP: Instagram, Facebook, TikTok." />
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {store.listSocialAccounts().map((a) => {
          const [label, tone] = status[a.status];
          return (
            <Card key={a.id}>
              <div className="flex items-center justify-between"><h2 className="font-semibold">{platformLabel[a.platform]}</h2><Badge tone={tone}>{label}</Badge></div>
              <p className="mt-1 text-sm text-slate-600">{a.handle}</p>
              <div className="mt-4"><Button variant={a.status === "disconnected" ? "primary" : "secondary"} disabled>{a.status === "disconnected" ? "Verbinden" : "Trennen"}</Button></div>
            </Card>
          );
        })}
      </div>
      <div className="mt-4"><Notice>OAuth-Verbindung folgt. Aktuell Sandbox-Modus: Posts werden nur simuliert.</Notice></div>
    </>
  );
}
