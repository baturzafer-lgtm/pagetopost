import type { Metadata } from "next";
import { SettingsForm } from "@/components/forms";
import { Card, PageHeader } from "@/components/ui";
import { roleLabel } from "@/lib/format";
import { canEditWorkspace } from "@/server/permissions";
import { requireWorkspace } from "@/server/session";

export const metadata: Metadata = { title: "Einstellungen" };

export default async function SettingsPage() {
  const { workspace, role, user } = await requireWorkspace();
  return (
    <>
      <PageHeader title="Einstellungen" description="Workspace und Stil-Vorgaben für Vorschläge." />
      <Card className="mb-4">
        <p className="text-sm text-slate-600">Angemeldet als <strong>{user.name}</strong> ({user.email}) · Rolle: {roleLabel[role]}</p>
      </Card>
      <Card><SettingsForm name={workspace.name} style={workspace.style} canEdit={canEditWorkspace(role)} /></Card>
    </>
  );
}
