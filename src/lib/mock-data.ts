import type {
  AiKeyRef,
  Budget,
  ContentSuggestion,
  GenerationJob,
  Member,
  Post,
  SiteSource,
  SocialAccount,
  SubscriptionPlan,
  Workspace,
} from "./types";

export const workspace: Workspace = {
  id: "ws_1",
  name: "Café Sonnenschein",
  ownerId: "m_1",
  createdAt: "2026-11-20T09:00:00Z",
  brandTone: "Herzlich, locker, regional",
  stylePreference: "auto",
  styleNotes: {
    people: "Gäste und Team, natürlich und unposed",
    rooms: "Heller Gastraum, Holztische, Terrasse",
  },
  subscriptionPlanId: "plan_3",
};

export const members: Member[] = [
  { id: "m_1", workspaceId: "ws_1", name: "Anna Berger", email: "anna@sonnenschein.example", role: "owner", status: "active" },
  { id: "m_2", workspaceId: "ws_1", name: "Lukas Maier", email: "lukas@sonnenschein.example", role: "admin", status: "active" },
  { id: "m_3", workspaceId: "ws_1", name: "Sophie Huber", email: "sophie@sonnenschein.example", role: "editor", status: "invited" },
];

export const sources: SiteSource[] = [
  { id: "src_1", workspaceId: "ws_1", url: "https://sonnenschein.example", title: "Café Sonnenschein – Startseite", status: "ready", lastCrawledAt: "2026-12-01T10:15:00Z", pagesFound: 12, imagesFound: 38 },
  { id: "src_2", workspaceId: "ws_1", url: "https://sonnenschein.example/events", title: "Events & Veranstaltungen", status: "crawling", lastCrawledAt: null, pagesFound: 0, imagesFound: 0 },
];

export const suggestions: ContentSuggestion[] = [
  { id: "sug_1", workspaceId: "ws_1", sourceId: "src_1", kind: "text", title: "Frühstücks-Special am Wochenende", body: "Starte entspannt in den Sonntag: unser Brunch mit regionalen Zutaten wartet auf dich. Jetzt Tisch reservieren!", status: "open" },
  { id: "sug_2", workspaceId: "ws_1", sourceId: "src_1", kind: "image", title: "Terrasse im Abendlicht", body: "Bildidee: Warmes Abendlicht auf der Terrasse, Gäste mit Spritz, Girlanden im Hintergrund.", status: "open" },
  { id: "sug_3", workspaceId: "ws_1", sourceId: "src_1", kind: "video", title: "Kuchen entsteht – 15 Sekunden", body: "Videoidee: Zeitraffer vom Backen bis zum Anschnitt, sanfte Musik, Ton: Kaffeemaschine und Besteck.", status: "accepted" },
  { id: "sug_4", workspaceId: "ws_1", sourceId: "src_1", kind: "text", title: "Vorstellung: Unser Team", body: "Hinter jedem guten Kaffee steht ein Team mit Leidenschaft. Heute: Lukas, unser Barista seit 2019.", status: "open" },
];

export const jobs: GenerationJob[] = [
  { id: "job_1", workspaceId: "ws_1", suggestionId: "sug_3", provider: "video-api", kind: "video", status: "running", costCents: 180, createdAt: "2026-12-03T18:30:00Z" },
  { id: "job_2", workspaceId: "ws_1", suggestionId: "sug_2", provider: "image-api", kind: "image", status: "done", costCents: 12, createdAt: "2026-12-02T14:05:00Z" },
  { id: "job_3", workspaceId: "ws_1", suggestionId: "sug_2", provider: "image-api", kind: "image", status: "stopped_by_budget", costCents: 0, createdAt: "2026-12-03T08:00:00Z" },
];

export const budgets: Budget[] = [
  { id: "bud_1", workspaceId: "ws_1", scope: "generation", period: "monthly", softCapCents: 4000, hardCapCents: 5000, spentCents: 3120 },
  { id: "bud_2", workspaceId: "ws_1", scope: "ads", period: "monthly", softCapCents: 10000, hardCapCents: 15000, spentCents: 0 },
];

export const aiKeys: AiKeyRef[] = [
  { id: "key_1", workspaceId: "ws_1", provider: "openai", label: "OpenAI (Text & Bild)", maskedKey: "sk-…a1b2", status: "connected" },
  { id: "key_2", workspaceId: "ws_1", provider: "image-api", label: "Bild-API", maskedKey: "—", status: "missing" },
  { id: "key_3", workspaceId: "ws_1", provider: "video-api", label: "Video-API (mit Ton)", maskedKey: "—", status: "missing" },
];

export const socialAccounts: SocialAccount[] = [
  { id: "soc_1", workspaceId: "ws_1", platform: "instagram", handle: "@cafe.sonnenschein", status: "sandbox" },
  { id: "soc_2", workspaceId: "ws_1", platform: "facebook", handle: "Café Sonnenschein", status: "sandbox" },
  { id: "soc_3", workspaceId: "ws_1", platform: "tiktok", handle: "—", status: "disconnected" },
];

export const posts: Post[] = [
  { id: "post_1", workspaceId: "ws_1", suggestionId: "sug_1", platform: "instagram", caption: "Starte entspannt in den Sonntag – Brunch mit regionalen Zutaten.", mediaKind: "image", status: "in_review", scheduledAt: null, publishedAt: null },
  { id: "post_2", workspaceId: "ws_1", suggestionId: "sug_3", platform: "tiktok", caption: "So entsteht unser Lieblingskuchen.", mediaKind: "video", status: "draft", scheduledAt: null, publishedAt: null },
  { id: "post_3", workspaceId: "ws_1", suggestionId: "sug_4", platform: "facebook", caption: "Unser Team stellt sich vor: Lukas, Barista.", mediaKind: "text", status: "scheduled", scheduledAt: "2026-12-05T08:00:00Z", publishedAt: null },
  { id: "post_4", workspaceId: "ws_1", suggestionId: null, platform: "instagram", caption: "Advent im Café Sonnenschein.", mediaKind: "image", status: "published", scheduledAt: null, publishedAt: "2026-12-01T09:00:00Z" },
];

export const plans: SubscriptionPlan[] = [
  { id: "plan_1", months: 1, label: "Monatlich", pricePerMonthCents: 2900, totalCents: 2900, highlights: ["Jederzeit kündbar", "Alle Kernfunktionen"] },
  { id: "plan_3", months: 3, label: "3 Monate", pricePerMonthCents: 2500, totalCents: 7500, highlights: ["Rund 14 % sparen", "Alle Kernfunktionen"] },
  { id: "plan_6", months: 6, label: "6 Monate", pricePerMonthCents: 2200, totalCents: 13200, highlights: ["Rund 24 % sparen", "Alle Kernfunktionen"], recommended: true },
  { id: "plan_12", months: 12, label: "12 Monate", pricePerMonthCents: 1900, totalCents: 22800, highlights: ["Rund 34 % sparen", "Bester Preis"] },
];
