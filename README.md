# PageToPost

Aus der Homepage werden Social-Posts: PageToPost liest öffentliche Seiten aus, schlägt passende Inhalte vor, erzeugt Bilder/Videos über die **eigenen KI-Keys der Kunden** und postet nach Freigabe auf Instagram, Facebook und TikTok. Einnahmen ausschließlich über Abos (1 / 3 / 6 / 12 Monate).

> Stand: **Phase 2 – BYO-KI und Budgets**. Nutzer, Workspaces, Team, Quellen, Vorschläge, verschlüsselte KI-Keys, Generierungs-Jobs, Assets und Budgets liegen in SQLite (überleben Neustarts). Social Accounts, Posts und Abo-Pläne sind weiterhin Demo-Daten aus dem Mock-Store (`src/lib/store.ts`).

## Starten

Voraussetzung: Node.js 20+ und npm.

```bash
npm install
npm run dev      # Entwicklung: http://localhost:3000
npm run build    # Produktions-Build
npm run start    # Produktions-Server (nach build)
npm run lint
```

Beim ersten Start wird `data/pagetopost.db` angelegt und per Drizzle-Migration (`drizzle/`) eingerichtet. Ohne weitere Konfiguration läuft die Entwicklung mit E-Mail + Passwort.

```bash
cp .env.example .env.local   # optional: AUTH_SECRET, APP_ENCRYPTION_KEY, Google/Apple, DATABASE_PATH
npm test                     # Unit-Tests (SSRF, Extraktion, Vorschläge, Rollen, Verschlüsselung, Budgets, Jobs, Adapter)
npm run db:generate          # nach Schema-Änderungen in src/db/schema.ts
```

### Umgebungsvariablen (`.env.example`)

| Variable | Zweck |
| --- | --- |
| `AUTH_SECRET` | Pflicht in Produktion (`openssl rand -base64 33`); in der Entwicklung gibt es einen unsicheren Fallback |
| `APP_URL` | Basis-URL für Einladungslinks |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | Google-Login, aktiv sobald beide gesetzt sind |
| `AUTH_APPLE_ID` / `AUTH_APPLE_SECRET` | Apple-Login (HTTPS nötig), aktiv sobald beide gesetzt sind |
| `DATABASE_PATH` | SQLite-Datei, Standard `./data/pagetopost.db` |
| `APP_ENCRYPTION_KEY` | Pflicht in Produktion: 32 Byte (`openssl rand -base64 32`) für die AES-256-GCM-Verschlüsselung der Kunden-KI-Keys. In der Entwicklung gibt es einen unsicheren Fallback. Wechsel des Werts macht gespeicherte Keys unlesbar |
| `ASSET_DIR` | Ablage erzeugter Medien, Standard `./data/assets` |
| `SANDBOX_DELAY_MS` | Künstliche Wartezeit des Sandbox-Providers (Standard 2500 ms) |
| `OPENAI_*_MODEL`, `GEMINI_*_MODEL`, `REPLICATE_*_MODEL` | Optional: Modelle der Anbieter überschreiben (siehe `.env.example`) |
| `IMPORT_ALLOW_PRIVATE_HOSTS` | Nur lokal: erlaubt Import von localhost/privaten Adressen. In Produktion nie setzen |

Echte Schlüssel gehören nur in `.env.local` bzw. den Secret-Store des Hosters, nie ins Repo.

## Auth & Workspaces

- Auth.js (NextAuth v5) mit JWT-Session. Anmeldung per E-Mail + Passwort (scrypt-gehasht). Google und Apple erscheinen als Buttons und sind per Env aktivierbar. OAuth-Konten werden nur über eine verifizierte E-Mail mit bestehenden Konten verknüpft. Magic Link folgt, sobald es einen Mailversand gibt.
- Geschützt wird doppelt: `src/proxy.ts` leitet Besucher ohne Session zum Login (mit `callbackUrl`), und jede geschützte Seite bzw. Server-Action ruft `requireWorkspace()` selbst auf.
- Ein Nutzer gehört im MVP zu genau einem Workspace. Rollen: Inhaber:in, Admin, Redaktion, Lesezugriff (`src/server/permissions.ts`). Admins laden ein und verwalten Redaktion und Lesezugriff, nur die Inhaber:in verwaltet Admins, die Inhaber:in selbst kann nicht entfernt werden.
- Einladungen laufen über einen persönlichen Link (`/einladung/<token>`, 7 Tage gültig, einmalig). Einen E-Mail-Versand gibt es noch nicht; der Link wird auf der Team-Seite angezeigt.

## Homepage-Import

1. Die URL wird geprüft (`src/server/import/ssrf.ts`): nur http/https, keine Zugangsdaten, nur Port 80/443, keine privaten, Loopback-, Link-Local- oder Metadaten-Adressen. Das gilt auch für DNS-Auflösung und Weiterleitungen; die geprüfte IP wird direkt zum Verbinden genutzt. Limits: 10 s, 2 MB, 5 Weiterleitungen, nur HTML.
2. `extract.ts` liest Titel, Meta, Sprache, Überschriften, Haupttext, Bilder und interne Links und speichert sie als `SiteSource`.
3. `suggest.ts` erzeugt daraus Post-Texte sowie Bild- und Videoideen. Stil: „App entscheidet“ (Ton, Personen, Räume werden aus der Seite abgeleitet) oder manuell in den Einstellungen. Ohne OpenAI-Key arbeitet die Engine regelbasiert (`origin: "rules"`). Mit hinterlegtem Key erzeugt ein LLM die Vorschläge (`origin: "llm"`): Die Antwort wird per zod validiert, der Seiteninhalt steht nur als Daten im Prompt. Bei Fehler, ungültiger Antwort oder erreichtem Hard-Cap fällt der Import auf die Regeln zurück und zeigt einen Hinweis. Die tatsächlichen Token-Kosten werden gegen das Generierungs-Budget gebucht.

## BYO-KI, Jobs und Budgets

**Keys** (`/ki-keys`, nur Inhaber:in und Admins): OpenAI, Google Gemini (Imagen/Veo) und Replicate. Ein Key wird mit AES-256-GCM (`src/server/crypto.ts`, Schlüssel aus `APP_ENCRYPTION_KEY`, Workspace + Anbieter als AAD) verschlüsselt gespeichert. Clients erhalten nur die Maske (z. B. `sk-…1234`) und das Testergebnis, nie Klartext oder Chiffretext. „Testen“ ruft eine billige Lese-Anfrage beim Anbieter auf.

**Provider-Adapter** (`src/server/ai/`): ein Interface (`AiProviderAdapter`) mit `testKey`, `estimateCents`, `generateImage`, `generateVideo`, `generateText`. Neue Anbieter sind eine Datei plus Eintrag in `ai/index.ts`.

| Adapter | Bild | Video (mit Ton) | Text |
| --- | --- | --- | --- |
| `openai` | gpt-image-1 | Sora (`/v1/videos`) | Chat Completions (JSON) |
| `gemini` | Imagen | Veo 3 (Long-Running-Operation) | – |
| `replicate` | z. B. Flux schnell | z. B. Veo 3 Fast | – |
| `sandbox` | Platzhalter-SVG | animiertes SVG + WAV-Ton | – |

Der **Sandbox-Provider** braucht keinen Key, ist überall als „Mock“ gekennzeichnet und bucht simulierte Kosten (Bild 0,03 €, Video 0,25 €), damit Flow und Budgetstopp ohne echten Anbieter testbar sind. Die Adapter für OpenAI, Gemini und Replicate sind gegen gestubbte HTTP-Antworten getestet, aber noch nicht gegen die Live-APIs. Preise sind grobe Schätzungen; maßgeblich ist die Anbieter-Rechnung.

**Jobs** (`src/server/jobs.ts`): Bei einem Vorschlag „Medien erzeugen“ wählt man Bild oder Kurzvideo mit Ton und einen Anbieter (Sandbox immer, echte Anbieter nur mit Key). Vor dem Start werden Kosten geschätzt und gegen das Budget geprüft. `startJob` legt den Job atomar als `queued` an und reserviert die Schätzung. Ausgeführt wird er nach der Antwort per `after()` (`running` → `done` / `failed`); `/medien` aktualisiert sich selbst. Fehler stehen als Meldung am Job, Reservierung wird frei. Jobs, die nach einem Neustart hängen, werden nach 12 Minuten als fehlgeschlagen markiert. Hinweis: Die Ausführung läuft im Next-Prozess; für lange Videos auf Serverless-Hosts mit kurzem Timeout braucht es später eine Queue/Worker.

**Assets**: Dateien liegen über die Storage-Abstraktion (`src/server/storage.ts`, lokal unter `ASSET_DIR`, später z. B. S3/R2) und werden nur über `/api/assets/<id>` ausgeliefert, nach Prüfung von Session und Workspace, mit restriktiver CSP.

**Budgets** (`src/server/budget-logic.ts`, `budget.ts`): pro Workspace, Scope (`generation`, `ads`) und Monat (Zeitzone Europe/Vienna). Soft-Cap = Warnung, Hard-Cap = Stopp. Geprüft wird `Verbrauch + Reservierung laufender Jobs + Schätzung ≤ Hard-Cap`. Verbrauch ist ein Journal (`usage_entries`) in der DB. Standard: Generierung 20 € / 30 €. Das Ads-Budget ist nur Datenmodell und Anzeige; es werden keine Anzeigen geschaltet. Der Hinweis „App-eigene KI-Modelle“ ist ein Premium-Platzhalter ohne Funktion.

## Routen

| Route | Zweck |
| --- | --- |
| `/` | Landing-/Marketing-Seite |
| `/login`, `/registrieren` | Anmeldung und Registrierung (E-Mail; Google/Apple per Env) |
| `/onboarding` | Workspace anlegen, Homepage-URL, Stil-Modus |
| `/einladung/<token>` | Einladung ins Team annehmen |
| `/dashboard` | Übersicht: Kennzahlen, Generierungs-Budget, letzte Posts |
| `/quellen` | Homepages / Crawl-Status |
| `/vorschlaege` | Inhaltsvorschläge (Text, Bild, Video), Stil, Medien erzeugen |
| `/medien` | Generierungs-Jobs mit Status und Ergebnissen |
| `/ki-keys` | BYO-KI-Keys, Budgets, Premium-Platzhalter |
| `/api/assets/<id>` | Auslieferung erzeugter Medien (angemeldet, nur eigener Workspace) |
| `/pipeline` | Entwurf → Freigabe → Geplant → Historie |
| `/social` | Social Accounts (Instagram, Facebook, TikTok) |
| `/billing` | Abo-Stufen 1/3/6/12 Monate |
| `/team` | Mitglieder, Rollen, Einladungen |
| `/settings` | Workspace-Name, Stil-Kriterien |

Die Routen unter `src/app/(app)/` teilen sich die Dashboard-Shell: Seitenleiste am PC, untere Tab-Leiste plus „Mehr“-Menü am Handy.

## Architektur-Skizze

```text
Browser (Handy / PC, responsive Web-App, später PWA)
   │
   ▼
Next.js App Router (src/app)
   ├─ (marketing)  /            Landing
   ├─ auth         /login, /onboarding
   └─ (app)        Dashboard-Shell + Kernrouten
          │  Server Components lesen über ...
          ▼
   src/server/*          Auth-Helfer, Workspaces/Team, Quellen, Import (SSRF, Extraktion, Vorschläge)
                         KI-Keys (crypto), Provider-Adapter (ai/), Jobs, Budgets, Storage
   src/db/*              SQLite + Drizzle (Schema, Migrationen in drizzle/)
   src/lib/store.ts      Mock-Store für noch nicht gebaute Bereiche (Social, Posts, Pläne)
   src/lib/types.ts      Domain-Modell

Geplante Dienste (noch nicht gebaut):
   Freigabe-Pipeline (Medien aus Jobs → Posts) → Social-Publisher (IG / FB / TikTok)
   Billing (Stripe-Testmodus) · Magic Link / E-Mail-Versand
```

### Domain-Modell (`src/lib/types.ts`)

`Workspace` (inkl. Stil-Kriterien), `Member` (+ `Role`: owner/admin/editor/viewer), `Invite`, `SiteSource`, `ContentSuggestion`, `GenerationJob`, `Asset`, `Budget` (Soft-/Hard-Cap, Verbrauch, Reservierung), `AiKeyInfo` (nur maskierte Anzeige), `SocialAccount`, `Post` (draft → in_review → approved → scheduled → published), `SubscriptionPlan` (1/3/6/12 Monate).

### Struktur

```text
src/
  app/            Routen (App Router)
  components/     Logo, UI-Bausteine, Navigation
  db/             Drizzle-Schema und SQLite-Anbindung
  server/         Domänenlogik (Auth, Workspaces, Quellen, Import, KI-Keys, Jobs, Budgets)
  server/ai/      Provider-Adapter (OpenAI, Gemini, Replicate, Sandbox)
  lib/            Typen, Mock-Daten, Formatierung
drizzle/          SQL-Migrationen
```

## Nächste Schritte

Siehe Roadmap: Social-Connect + Freigabe-Pipeline (Medien aus Jobs in Posts übernehmen) → Abo-Checkout. Offen aus Phase 2: Live-Test der Anbieter-Adapter mit echten Keys, Queue/Worker für lange Videos auf Serverless-Hosts.
