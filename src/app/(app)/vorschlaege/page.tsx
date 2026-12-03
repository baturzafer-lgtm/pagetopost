import type { Metadata } from "next";
import { Badge, Button, Card, PageHeader } from "@/components/ui";
import { store } from "@/lib/store";

export const metadata: Metadata = { title: "Vorschläge" };

const kind = { text: "Text", image: "Bild", video: "Video" } as const;
const state = { open: ["Offen", "brand"], accepted: ["Übernommen", "green"], dismissed: ["Verworfen", "gray"] } as const;

export default function VorschlaegePage() {
  const ws = store.getWorkspace();
  return (
    <>
      <PageHeader title="Vorschläge" description="Post-Texte, Bild- und Videoideen aus deinen Quellen." />
      <Card title="Stil" className="mb-4">
        <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
          <div><dt className="text-slate-500">Modus</dt><dd>{ws.stylePreference === "auto" ? "App entscheidet" : "Manuell"}</dd></div>
          <div><dt className="text-slate-500">Tonalität</dt><dd>{ws.brandTone}</dd></div>
          <div><dt className="text-slate-500">Personen / Räume</dt><dd>{ws.styleNotes.people}; {ws.styleNotes.rooms}</dd></div>
        </dl>
      </Card>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {store.listSuggestions().map((s) => {
          const [label, tone] = state[s.status];
          return (
            <Card key={s.id}>
              <div className="flex items-center justify-between gap-2">
                <Badge tone="brand">{kind[s.kind]}</Badge>
                <Badge tone={tone}>{label}</Badge>
              </div>
              <h2 className="mt-3 font-semibold">{s.title}</h2>
              <p className="mt-1 text-sm text-slate-600">{s.body}</p>
              <div className="mt-4 flex gap-2">
                <Button disabled={s.status !== "open"}>Übernehmen</Button>
                <Button variant="secondary" disabled={s.status !== "open"}>Verwerfen</Button>
              </div>
            </Card>
          );
        })}
      </div>
    </>
  );
}
