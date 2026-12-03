export interface ProgressFacts {
  readySources: number;
  suggestions: number;
  runningJobs: number;
  doneMedia: number;
  channels: number;
  openPosts: number;
  failedPosts: number;
  postedPosts: number;
  firstMediumId: string | null;
}

export interface StepInfo {
  n: 1 | 2 | 3 | 4;
  label: string;
  done: boolean;
}

export interface NextStep {
  steps: StepInfo[];
  /** 1–4, 5 = alles geschafft. */
  current: 1 | 2 | 3 | 4 | 5;
  title: string;
  text: string;
  cta: string;
  href: string;
}

export const STEP_LABELS = ["Website", "Idee", "Bild oder Video", "Freigeben und posten"] as const;

/** Bestimmt aus dem Workspace-Stand den einen nächsten Schritt in einfacher Sprache. */
export function nextStep(f: ProgressFacts): NextStep {
  const done = [f.readySources > 0, f.doneMedia > 0 || f.runningJobs > 0 || f.postedPosts > 0, f.doneMedia > 0 || f.postedPosts > 0, f.postedPosts > 0];
  const steps = STEP_LABELS.map((label, i) => ({ n: (i + 1) as StepInfo["n"], label, done: done[i] }));
  const make = (current: NextStep["current"], title: string, text: string, cta: string, href: string): NextStep => ({ steps, current, title, text, cta, href });

  if (f.readySources === 0) return make(1, "Schritt 1: Gib deine Website ein", "Wir lesen sie und machen daraus Ideen für Beiträge. Das dauert wenige Sekunden.", "Website eingeben", "/quellen");
  if (f.postedPosts > 0 && f.openPosts === 0 && f.failedPosts === 0) return make(5, "Geschafft: Dein erster Beitrag ist raus", "Mach gleich den nächsten: Wähle eine neue Idee oder lies eine weitere Website ein.", "Nächste Idee wählen", "/vorschlaege");
  if (f.failedPosts > 0) return make(4, "Ein Beitrag konnte nicht gesendet werden", "Schau dir die Meldung an und versuche es erneut.", "Zum Beitrag", "/pipeline");
  if (f.openPosts > 0) return make(4, "Schritt 4: Beitrag freigeben und posten", "Prüfe den Text, gib ihn frei und veröffentliche ihn.", "Freigeben und posten", "/pipeline");
  if (f.doneMedia > 0) {
    if (f.channels === 0) return make(4, "Schritt 4: Verbinde einen Kanal", "Zum Ausprobieren reicht ein Test-Kanal. Der veröffentlicht nichts wirklich.", "Kanal verbinden", "/social");
    return make(4, "Schritt 4: Beitrag erstellen", "Dein Bild oder Video ist fertig. Daraus machen wir jetzt einen Beitrag.", "Beitrag erstellen", f.firstMediumId ? `/pipeline?medium=${f.firstMediumId}` : "/pipeline");
  }
  if (f.runningJobs > 0) return make(3, "Schritt 3: Dein Bild oder Video wird gemacht", "Das dauert einen Moment. Die Seite aktualisiert sich von selbst.", "Zu Bilder und Videos", "/medien");
  if (f.suggestions === 0) return make(2, "Noch keine Ideen gefunden", "Lies die Website noch einmal ein oder gib eine andere Adresse ein.", "Zur Website", "/quellen");
  return make(2, "Schritt 2: Wähle eine Idee", "Such dir eine Idee aus und erzeuge dazu ein Bild oder Video.", "Idee wählen", "/vorschlaege");
}
