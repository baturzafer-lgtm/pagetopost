import type { Metadata } from "next";
import { Button, Card, PageHeader, inputCls } from "@/components/ui";
import { store } from "@/lib/store";

export const metadata: Metadata = { title: "Einstellungen" };

export default function SettingsPage() {
  const ws = store.getWorkspace();
  return (
    <>
      <PageHeader title="Einstellungen" description="Workspace, Markenton und Stil-Vorgaben." />
      <Card>
        <form className="space-y-4">
          <label className="block text-sm font-medium">Workspace-Name<input defaultValue={ws.name} className={`${inputCls} mt-1`} /></label>
          <label className="block text-sm font-medium">Tonalität<input defaultValue={ws.brandTone} className={`${inputCls} mt-1`} /></label>
          <label className="block text-sm font-medium">Personen<input defaultValue={ws.styleNotes.people} className={`${inputCls} mt-1`} /></label>
          <label className="block text-sm font-medium">Räumlichkeiten<input defaultValue={ws.styleNotes.rooms} className={`${inputCls} mt-1`} /></label>
          <Button type="submit" disabled>Speichern</Button>
        </form>
      </Card>
    </>
  );
}
