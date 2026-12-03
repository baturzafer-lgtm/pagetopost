export type Id = string;
export type ISODate = string;

export type Role = "owner" | "admin" | "editor" | "viewer";
export type SocialPlatform = "instagram" | "facebook" | "tiktok";
export type AiProvider = "openai" | "image-api" | "video-api";
export type MediaKind = "text" | "image" | "video";
export type PlanMonths = 1 | 3 | 6 | 12;

export interface StyleCriteria {
  /** "auto": die App entscheidet; "manual": die Angaben unten gelten. */
  mode: "auto" | "manual";
  tonality: string;
  people: string;
  rooms: string;
}

export interface Workspace {
  id: Id;
  name: string;
  ownerId: Id;
  createdAt: ISODate;
  style: StyleCriteria;
}

export interface Member {
  id: Id;
  workspaceId: Id;
  userId: Id;
  name: string;
  email: string;
  role: Role;
}

export interface Invite {
  id: Id;
  workspaceId: Id;
  email: string;
  role: Exclude<Role, "owner">;
  token: string;
  createdAt: ISODate;
  expiresAt: ISODate;
}

export interface SiteSource {
  id: Id;
  workspaceId: Id;
  url: string;
  title: string;
  description: string;
  language: string;
  textExcerpt: string;
  headings: string[];
  images: string[];
  linksFound: number;
  status: "pending" | "crawling" | "ready" | "error";
  errorMessage: string | null;
  lastCrawledAt: ISODate | null;
}

export interface ContentSuggestion {
  id: Id;
  workspaceId: Id;
  sourceId: Id;
  kind: MediaKind;
  title: string;
  body: string;
  status: "open" | "accepted" | "dismissed";
  /** "rules" = regelbasierter Fallback, "llm" = per Kunden-Key (noch nicht umgesetzt). */
  origin: "rules" | "llm";
}

export interface GenerationJob {
  id: Id;
  workspaceId: Id;
  suggestionId: Id;
  provider: AiProvider;
  kind: Exclude<MediaKind, "text">;
  status: "queued" | "running" | "done" | "failed" | "stopped_by_budget";
  costCents: number;
  createdAt: ISODate;
}

export interface Budget {
  id: Id;
  workspaceId: Id;
  scope: "generation" | "ads";
  period: "monthly";
  softCapCents: number;
  hardCapCents: number;
  spentCents: number;
}

export interface AiKeyRef {
  id: Id;
  workspaceId: Id;
  provider: AiProvider;
  label: string;
  /** Nur Maske (z. B. "sk-…a1b2"); der echte Schlüssel gehört später in einen Secret-Store. */
  maskedKey: string;
  status: "connected" | "missing";
}

export interface SocialAccount {
  id: Id;
  workspaceId: Id;
  platform: SocialPlatform;
  handle: string;
  status: "connected" | "expired" | "sandbox" | "disconnected";
}

export interface Post {
  id: Id;
  workspaceId: Id;
  suggestionId: Id | null;
  platform: SocialPlatform;
  caption: string;
  mediaKind: MediaKind;
  status: "draft" | "in_review" | "approved" | "scheduled" | "published" | "failed";
  scheduledAt: ISODate | null;
  publishedAt: ISODate | null;
}

export interface SubscriptionPlan {
  id: Id;
  months: PlanMonths;
  label: string;
  pricePerMonthCents: number;
  totalCents: number;
  highlights: string[];
  recommended?: boolean;
}
