# PageToPost

Aus der Homepage werden Social-Posts: PageToPost liest öffentliche Seiten aus, schlägt passende Inhalte vor, erzeugt Bilder/Videos über die **eigenen KI-Keys der Kunden** und postet nach Freigabe auf Instagram, Facebook und TikTok. Einnahmen ausschließlich über Abos (1 / 3 / 6 / 12 Monate).

> Stand: **Phase 1 – Auth, Workspaces, Homepage-Import**. Nutzer, Workspaces, Team, Quellen und Vorschläge liegen in SQLite (überleben Neustarts). KI-Jobs, Budgets, KI-Keys, Social Accounts, Posts und Abo-Pläne sind weiterhin Demo-Daten aus dem Mock-Store (`src/lib/store.ts`).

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
cp .env.example .env.local   # optional: AUTH_SECRET, Google/Apple, DATABASE_PATH
npm test                     # Unit-Tests (SSRF, Extraktion, Vorschläge, Rollen)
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
3. `suggest.ts` erzeugt daraus Post-Texte sowie Bild- und Videoideen (regelbasiert). Stil: „App entscheidet“ (Ton, Personen, Räume werden aus der Seite abgeleitet) oder manuell in den Einstellungen. `generateSuggestions` hat bereits einen Platz für einen Kunden-Key; solange er fehlt (oder die LLM-Anbindung noch nicht gebaut ist), greift der Regel-Fallback (`origin: "rules"`).

## Routen

| Route | Zweck |
| --- | --- |
| `/` | Landing-/Marketing-Seite |
| `/login`, `/registrieren` | Anmeldung und Registrierung (E-Mail; Google/Apple per Env) |
| `/onboarding` | Workspace anlegen, Homepage-URL, Stil-Modus |
| `/einladung/<token>` | Einladung ins Team annehmen |
| `/dashboard` | Übersicht: Kennzahlen, Budget, letzte Posts |
| `/quellen` | Homepages / Crawl-Status |
| `/vorschlaege` | Inhaltsvorschläge (Text, Bild, Video) und Stil |
| `/ki-keys` | BYO-KI-Keys, Budgets, Generierungs-Jobs |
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
   src/db/*              SQLite + Drizzle (Schema, Migrationen in drizzle/)
   src/lib/store.ts      Mock-Store für noch nicht gebaute Bereiche (KI, Budgets, Social, Posts, Pläne)
   src/lib/types.ts      Domain-Modell

Geplante Dienste (noch nicht gebaut):
   LLM-Vorschläge per Kunden-Key → KI-Jobs (Kunden-Keys, Budget-Check)
          → Freigabe-Pipeline → Social-Publisher (IG / FB / TikTok)
   Billing (Stripe-Testmodus) · Magic Link / E-Mail-Versand
```

### Domain-Modell (`src/lib/types.ts`)

`Workspace` (inkl. Stil-Kriterien), `Member` (+ `Role`: owner/admin/editor/viewer), `Invite`, `SiteSource`, `ContentSuggestion`, `GenerationJob`, `Budget` (Soft-/Hard-Cap), `AiKeyRef` (nur maskierte Anzeige), `SocialAccount`, `Post` (draft → in_review → approved → scheduled → published), `SubscriptionPlan` (1/3/6/12 Monate).

### Struktur

```text
src/
  app/            Routen (App Router)
  components/     Logo, UI-Bausteine, Navigation
  db/             Drizzle-Schema und SQLite-Anbindung
  server/         Domänenlogik (Auth, Workspaces, Quellen, Import)
  lib/            Typen, Mock-Daten, Formatierung
drizzle/          SQL-Migrationen
```

## Nächste Schritte

Siehe Roadmap: BYO-KI + Budgetstopp (inkl. LLM-Vorschläge) → Social-Connect + Freigabe-Pipeline → Abo-Checkout.
