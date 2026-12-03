# PageToPost

Aus der Homepage werden Social-Posts: PageToPost liest öffentliche Seiten aus, schlägt passende Inhalte vor, erzeugt Bilder/Videos über die **eigenen KI-Keys der Kunden** und postet nach Freigabe auf Instagram, Facebook und TikTok. Einnahmen ausschließlich über Abos (1 / 3 / 6 / 12 Monate).

> Stand: **Phase 0 – App-Gerüst**. Alle Daten kommen aus einem In-Memory-Mock-Store. Auth, Crawler, KI-Anbindung, Social-OAuth und Checkout sind bewusst noch nicht implementiert.

## Starten

Voraussetzung: Node.js 20+ und npm.

```bash
npm install
npm run dev      # Entwicklung: http://localhost:3000
npm run build    # Produktions-Build
npm run start    # Produktions-Server (nach build)
npm run lint
```

Es werden keine Secrets benötigt. Zukünftige Schlüssel gehören in `.env.local` (nicht committen).

## Routen

| Route | Zweck |
| --- | --- |
| `/` | Landing-/Marketing-Seite |
| `/login` | Anmeldung (E-Mail, Google, Apple – Stub) |
| `/onboarding` | Homepage-URL und Stil-Modus |
| `/dashboard` | Übersicht: Kennzahlen, Budget, letzte Posts |
| `/quellen` | Homepages / Crawl-Status |
| `/vorschlaege` | Inhaltsvorschläge (Text, Bild, Video) und Stil |
| `/ki-keys` | BYO-KI-Keys, Budgets, Generierungs-Jobs |
| `/pipeline` | Entwurf → Freigabe → Geplant → Historie |
| `/social` | Social Accounts (Instagram, Facebook, TikTok) |
| `/billing` | Abo-Stufen 1/3/6/12 Monate |
| `/team` | Mitglieder und Rollen |
| `/settings` | Workspace, Markenton, Stil |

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
   src/lib/store.ts      In-Memory-Store (später: DB-Schicht, gleiche API)
   src/lib/mock-data.ts  Seed-Daten (Café-Beispiel)
   src/lib/types.ts      Domain-Modell

Geplante Dienste (noch nicht gebaut):
   Crawler → Vorschlags-Engine → KI-Jobs (Kunden-Keys, Budget-Check)
          → Freigabe-Pipeline → Social-Publisher (IG / FB / TikTok)
   Billing (Stripe-Testmodus) · Auth (E-Mail, Google, Apple)
```

### Domain-Modell (`src/lib/types.ts`)

`Workspace`, `Member` (+ `Role`: owner/admin/editor/viewer), `SiteSource`, `ContentSuggestion`, `GenerationJob`, `Budget` (Soft-/Hard-Cap), `AiKeyRef` (nur maskierte Anzeige), `SocialAccount`, `Post` (draft → in_review → approved → scheduled → published), `SubscriptionPlan` (1/3/6/12 Monate).

### Struktur

```text
src/
  app/            Routen (App Router)
  components/     Logo, UI-Bausteine, Navigation
  lib/            Typen, Mock-Daten, Store, Formatierung
```

## Nächste Schritte

Siehe Roadmap: Auth + Workspaces → Homepage-Crawler + Vorschläge → BYO-KI + Budgetstopp → Social-Connect + Freigabe-Pipeline → Abo-Checkout.
