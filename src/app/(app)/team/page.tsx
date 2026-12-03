import type { Metadata } from "next";
import { Badge, Button, Card, PageHeader, inputCls } from "@/components/ui";
import { store } from "@/lib/store";
import { roleLabel } from "@/lib/format";

export const metadata: Metadata = { title: "Team & Admins" };

export default function TeamPage() {
  return (
    <>
      <PageHeader title="Team & Admins" description="Inhaber:in, Admins und Redaktion verwalten." />
      <Card className="mb-4">
        <form className="flex flex-col gap-3 sm:flex-row">
          <input type="email" placeholder="E-Mail der Person" aria-label="E-Mail einladen" className={inputCls} />
          <select aria-label="Rolle" className={`${inputCls} sm:max-w-44`} defaultValue="admin"><option value="admin">Admin</option><option value="editor">Redaktion</option><option value="viewer">Lesezugriff</option></select>
          <Button type="submit" disabled>Einladen</Button>
        </form>
      </Card>
      <Card>
        <ul className="divide-y divide-slate-100">
          {store.listMembers().map((m) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
              <div><p className="font-medium">{m.name}</p><p className="text-slate-500">{m.email}</p></div>
              <div className="flex gap-2"><Badge tone="brand">{roleLabel[m.role]}</Badge>{m.status === "invited" && <Badge tone="amber">Eingeladen</Badge>}</div>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
