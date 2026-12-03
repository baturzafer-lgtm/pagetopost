import type { AiKeyRef, Budget, GenerationJob, Post, SocialAccount, SubscriptionPlan } from "./types";

export const jobs: GenerationJob[] = [
  { id: "job_1", workspaceId: "demo", suggestionId: "sug_3", provider: "video-api", kind: "video", status: "running", costCents: 180, createdAt: "2026-12-03T18:30:00Z" },
  { id: "job_2", workspaceId: "demo", suggestionId: "sug_2", provider: "image-api", kind: "image", status: "done", costCents: 12, createdAt: "2026-12-02T14:05:00Z" },
  { id: "job_3", workspaceId: "demo", suggestionId: "sug_2", provider: "image-api", kind: "image", status: "stopped_by_budget", costCents: 0, createdAt: "2026-12-03T08:00:00Z" },
];

export const budgets: Budget[] = [
  { id: "bud_1", workspaceId: "demo", scope: "generation", period: "monthly", softCapCents: 4000, hardCapCents: 5000, spentCents: 3120 },
  { id: "bud_2", workspaceId: "demo", scope: "ads", period: "monthly", softCapCents: 10000, hardCapCents: 15000, spentCents: 0 },
];

export const aiKeys: AiKeyRef[] = [
  { id: "key_1", workspaceId: "demo", provider: "openai", label: "OpenAI (Text & Bild)", maskedKey: "sk-…a1b2", status: "connected" },
  { id: "key_2", workspaceId: "demo", provider: "image-api", label: "Bild-API", maskedKey: "—", status: "missing" },
  { id: "key_3", workspaceId: "demo", provider: "video-api", label: "Video-API (mit Ton)", maskedKey: "—", status: "missing" },
];

export const socialAccounts: SocialAccount[] = [
  { id: "soc_1", workspaceId: "demo", platform: "instagram", handle: "@cafe.sonnenschein", status: "sandbox" },
  { id: "soc_2", workspaceId: "demo", platform: "facebook", handle: "Café Sonnenschein", status: "sandbox" },
  { id: "soc_3", workspaceId: "demo", platform: "tiktok", handle: "—", status: "disconnected" },
];

export const posts: Post[] = [
  { id: "post_1", workspaceId: "demo", suggestionId: "sug_1", platform: "instagram", caption: "Starte entspannt in den Sonntag – Brunch mit regionalen Zutaten.", mediaKind: "image", status: "in_review", scheduledAt: null, publishedAt: null },
  { id: "post_2", workspaceId: "demo", suggestionId: "sug_3", platform: "tiktok", caption: "So entsteht unser Lieblingskuchen.", mediaKind: "video", status: "draft", scheduledAt: null, publishedAt: null },
  { id: "post_3", workspaceId: "demo", suggestionId: "sug_4", platform: "facebook", caption: "Unser Team stellt sich vor: Lukas, Barista.", mediaKind: "text", status: "scheduled", scheduledAt: "2026-12-05T08:00:00Z", publishedAt: null },
  { id: "post_4", workspaceId: "demo", suggestionId: null, platform: "instagram", caption: "Advent im Café Sonnenschein.", mediaKind: "image", status: "published", scheduledAt: null, publishedAt: "2026-12-01T09:00:00Z" },
];

export const plans: SubscriptionPlan[] = [
  { id: "plan_1", months: 1, label: "Monatlich", pricePerMonthCents: 2900, totalCents: 2900, highlights: ["Jederzeit kündbar", "Alle Kernfunktionen"] },
  { id: "plan_3", months: 3, label: "3 Monate", pricePerMonthCents: 2500, totalCents: 7500, highlights: ["Rund 14 % sparen", "Alle Kernfunktionen"] },
  { id: "plan_6", months: 6, label: "6 Monate", pricePerMonthCents: 2200, totalCents: 13200, highlights: ["Rund 24 % sparen", "Alle Kernfunktionen"], recommended: true },
  { id: "plan_12", months: 12, label: "12 Monate", pricePerMonthCents: 1900, totalCents: 22800, highlights: ["Rund 34 % sparen", "Bester Preis"] },
];
