# PageToPost

Aus der Homepage werden Social-Posts: PageToPost liest öffentliche Seiten aus, schlägt passende Inhalte vor, erzeugt Bilder/Videos über die **eigenen KI-Keys der Kunden** und postet nach Freigabe auf Instagram, Facebook und TikTok. Einnahmen ausschließlich über Abos (1 / 3 / 6 / 12 Monate).

> Stand: **Social-Pipeline, Abo-Billing und Premium (Mock)**. Nutzer, Workspaces, Team, Quellen, Vorschläge, verschlüsselte KI-Keys und Social-Tokens, Jobs, Assets, Budgets, Posts, Abos und das Premium-Journal liegen in SQLite. Ohne Developer-App- und Stripe-Zugangsdaten laufen Mock-Kanal und Dev-Test-Abo; Premium-Modelle sind ein Platzhalter-Provider.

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
| `META_*`, `TIKTOK_*`, `YOUTUBE_*`, `X_*` | Developer-App-Zugangsdaten der Social-Kanäle (siehe „Social-Pipeline“) |
| `SCHEDULER_DISABLED`, `SCHEDULER_INTERVAL_MS` | Scheduler für geplante Beiträge aus-/einstellen (Standard alle 30 s) |
| `TRIAL_DAYS`, `PLAN_PRICE_*_CENTS`, `STRIPE_*`, `BILLING_DEV_MODE` | Abo-Billing (siehe „Abo-Billing“) |
| `PREMIUM_ENABLED`, `PREMIUM_PRICE_*_CENTS` | Premium-Leistungen an/aus und Preise (siehe „Premium“) |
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

**Budgets** (`src/server/budget-logic.ts`, `budget.ts`): pro Workspace, Scope (`generation`, `ads`, `premium`) und Monat (Zeitzone Europe/Vienna). Soft-Cap = Warnung, Hard-Cap = Stopp. Geprüft wird `Verbrauch + Reservierung laufender Jobs + Schätzung ≤ Hard-Cap`. Verbrauch ist ein Journal (`usage_entries`) in der DB. Standard: Generierung 20 € / 30 €. Das Ads-Budget ist nur Datenmodell und Anzeige; es werden keine Anzeigen geschaltet. Dazu kommt der Scope `premium` mit eigenem Limit (siehe „Premium“).

## Social-Pipeline

**Kanäle** (`/social`, `src/server/social/`): Instagram, Facebook (Meta), TikTok, YouTube und X als Adapter-Interface (`SocialAdapter`: OAuth-Start/Callback, Token-Refresh, `publish`, `remove`). Access-/Refresh-Tokens werden wie die KI-Keys mit AES-256-GCM verschlüsselt (Kontext Workspace + Plattform). Ohne Developer-App-Zugangsdaten steht nur der **Mock-Kanal** bereit, der überall als „Mock“ gekennzeichnet ist und nichts veröffentlicht. Die echten Adapter sind per Env aktiv (Zugangsdaten in `.env.local`) und gegen gestubbte HTTP-Antworten getestet, **nicht** gegen die Live-APIs.

**Redirect-URI** jeder Developer-App: `${APP_URL}/api/social/callback/<instagram|facebook|tiktok|youtube|x>` (`APP_URL` muss öffentlich erreichbar sein; Instagram/TikTok/Facebook holen Medien über signierte Links `/api/public-media/<token>`, 1 h gültig).

**Pipeline** (`/pipeline`, `src/server/posts.ts`): Entwurf aus Vorschlag und/oder erzeugten Medien → Zur Freigabe → Freigabe durch Admin/Owner → sofort veröffentlichen oder planen. Status: `draft`, `in_review`, `approved`, `scheduled`, `posting`, `posted`, `failed`. Verlauf je Beitrag, Retry mit Backoff (bis 3 Versuche: 5 min, 15 min), Löschen/Widerruf, wo die API es erlaubt. Der **Scheduler** (`src/server/scheduler.ts`, gestartet über `src/instrumentation.ts`) läuft im Next-Prozess und veröffentlicht fällige Beiträge; hängende `posting`-Beiträge werden nach 10 min zurückgesetzt. Auf Serverless-Hosts braucht es später einen Cron/Worker.

Bekannte Grenzen: TikTok-Apps ohne Audit dürfen nur privat posten (`TIKTOK_PRIVACY_LEVEL`); Instagram bietet keine API zum Löschen; X-Video ist nicht angebunden; Meta verlangt App Review für fremde Konten; Google/YouTube verlangt Verifizierung für sensible Scopes. Das Ads-Budget bleibt Datenmodell und Anzeige.

## Abo-Billing

Pläne mit **1 / 3 / 6 / 12 Monaten** (`src/server/billing/`), Preise pro Monat per Konfiguration (`PLAN_PRICE_*_CENTS`, Platzhalter). Neue Workspaces starten mit einem Testzeitraum (`TRIAL_DAYS`, Standard 14).

**Gating** (`access-logic.ts`, `ensureAccess`): Ohne aktives Abo oder Testzeitraum ist der Workspace schreibgeschützt (3 Tage Karenz bei Zahlungsproblemen). Gesperrt werden Import, Medien erzeugen, Premium, Beiträge anlegen/freigeben/planen/veröffentlichen; Lesen bleibt möglich.

**Stripe** (aktiv, wenn `STRIPE_SECRET_KEY` und alle vier `STRIPE_PRICE_*` gesetzt sind): Checkout, Customer Portal, Webhook `POST ${APP_URL}/api/webhooks/stripe` mit Signaturprüfung (`STRIPE_WEBHOOK_SECRET`), idempotent über die Tabelle `stripe_events`, veraltete Events werden verworfen. Einzurichten in Stripe: vier wiederkehrende Preise (Intervall Monat, Intervallanzahl 1/3/6/12), Webhook-Endpunkt mit den Events `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.payment_failed`, und die Customer-Portal-Konfiguration.

**Dev-Modus**: Ohne Stripe-Keys schaltet „Test-Abo aktivieren“ den Workspace ohne Zahlung frei, klar gekennzeichnet. In Produktion nur mit `BILLING_DEV_MODE=true`.

**Phase 2:** Apple/Google In-App-Purchase für native Store-Apps ist noch nicht umgesetzt.

## Premium (App-eigene KI-Leistungen, Mock)

Pro Auftrag wählt der Kunde zwischen **„Meine eigenen KI-Accounts“** (BYO-Keys, Kosten beim Anbieter) und **„App-eigene KI-Leistungen (Premium)“** (kostenpflichtig, deutlich teurer, `src/server/premium/`). Premium wird nie automatisch gewählt, auch nicht als Fallback.

- **Bestätigungspflicht:** `startPremiumOrder` legt nur etwas an, wenn `acknowledged === true` (aktiver Klick auf „Kostenpflichtig beauftragen“ im Bestätigungs-Modal) und die bestätigte Gesamtsumme dem aktuellen Preis entspricht. Das Modal zeigt Leistung, Umfang (Anzahl Bilder, Videolänge mit Ton), Qualität/Modell, Einzelpreis, Gesamtsumme und Budgetstand danach. Nur Inhaber:in und Admins dürfen bestätigen.
- **Hinweise:** beim Wechsel von eigenen Keys auf Premium; wenn eigene Keys fehlen oder das Generierungs-Budget (Soft-/Hard-Cap) erreicht ist, mit Premium als Ausweg; bei 80 % und 100 % des Premium-Budgets (auch vorab im Modal), im Dashboard und in Billing.
- **„Leistungen und Preise“:** Tabelle (Leistung, Umfang, Preis) in `/billing#preise`, in `/ki-keys` und im Generierungs-Dialog. Preise per `PREMIUM_PRICE_<ID>_CENTS` (`IMAGE_STANDARD`, `IMAGE_HD`, `VIDEO_SHORT`, `VIDEO_LONG`), abschaltbar mit `PREMIUM_ENABLED=false`.
- **Budget:** eigener Scope `premium`, getrennt vom Generierungs-Budget, Standard-Limit 0 € (muss aktiv festgelegt werden). Reservierungen und Verbrauch zählen nur im Premium-Budget.
- **Journal** (`/billing#journal`): jede Premium-Leistung mit Datum, Umfang, Preis, Status (Beauftragt, Wird erzeugt, Geliefert, Fehlgeschlagen) und tatsächlich berechnetem Betrag. Berechnet wird nur bei Lieferung; fehlgeschlagene Aufträge kosten nichts. Die Bestellung speichert einen Preis-Snapshot.
- **Modelle:** Platzhalter-Provider (`premium/provider.ts`, liefert Sandbox-Medien, überall „Mock“). Flow, Hinweise, Kosten und Journal sind echt und getestet; echte gehostete Modelle sind später austauschbar. Premium-Medien gelten als Mock und werden nicht auf echten Kanälen gepostet.

## Routen

| Route | Zweck |
| --- | --- |
| `/` | Landing-/Marketing-Seite |
| `/login`, `/registrieren` | Anmeldung und Registrierung (E-Mail; Google/Apple per Env) |
| `/onboarding` | Workspace anlegen, Homepage-URL, Stil-Modus |
| `/einladung/<token>` | Einladung ins Team annehmen |
| `/dashboard` | Übersicht: Kennzahlen, Generierungs-Budget, Premium-Hinweise, letzte Posts |
| `/quellen` | Homepages / Crawl-Status |
| `/vorschlaege` | Inhaltsvorschläge (Text, Bild, Video), Stil, Medien erzeugen |
| `/medien` | Generierungs-Jobs mit Status und Ergebnissen |
| `/ki-keys` | BYO-KI-Keys, Budgets (Generierung, Ads, Premium), Leistungen und Preise |
| `/api/assets/<id>` | Auslieferung erzeugter Medien (angemeldet, nur eigener Workspace) |
| `/pipeline` | Entwurf → Freigabe → Geplant → Historie |
| `/social` | Social Accounts verbinden (Instagram, Facebook, TikTok, YouTube, X; Mock) |
| `/api/social/callback/<plattform>` | OAuth-Callback der Kanäle |
| `/api/public-media/<token>` | Signierter, befristeter Medienlink für Plattform-Abruf |
| `/api/webhooks/stripe` | Stripe-Webhook (Signaturprüfung) |
| `/billing` | Abo-Status und -Pläne 1/3/6/12 Monate, Leistungen und Preise, Premium-Journal |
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
   src/server/social*    Social-Adapter, Posts, Scheduler (im Prozess)
   src/server/billing    Pläne, Abo-Status, Gating, Stripe, Webhook
   src/server/premium    Katalog, Bestätigung, Journal, Mock-Provider
   src/lib/types.ts      Domain-Modell

Noch nicht gebaut: Magic Link / E-Mail-Versand, Queue/Worker für Serverless, native IAP (Phase 2)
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

Live-Test der KI-, Social- und Stripe-Anbindung mit echten Zugangsdaten; Queue/Worker für lange Videos und geplante Beiträge auf Serverless-Hosts; echte Premium-Modelle statt Mock; Apple/Google In-App-Purchase (Phase 2).
