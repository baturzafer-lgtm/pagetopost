export type Id = string;
export type ISODate = string;

export type Role = "owner" | "admin" | "editor" | "viewer";
export type SocialPlatform = "instagram" | "facebook" | "tiktok" | "youtube" | "x";
export type AiProviderId = "openai" | "gemini" | "replicate";
/** "sandbox" ist der Mock-Provider ohne Key. */
/** Eigene KI-Accounts (BYO) oder Sandbox. */
export type OwnGenerationProviderId = AiProviderId | "sandbox";
/** Zusätzlich die kostenpflichtigen App-eigenen Premium-Leistungen. */
export type GenerationProviderId = OwnGenerationProviderId | "premium";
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
  /** "rules" = regelbasierter Fallback, "llm" = per Kunden-Key erzeugt. */
  origin: "rules" | "llm";
}

export interface GenerationJob {
  id: Id;
  workspaceId: Id;
  suggestionId: Id | null;
  createdBy: Id;
  provider: GenerationProviderId;
  kind: "image" | "video";
  prompt: string;
  status: "queued" | "running" | "done" | "failed";
  estimatedCents: number;
  costCents: number;
  errorMessage: string | null;
  createdAt: ISODate;
  startedAt: ISODate | null;
  finishedAt: ISODate | null;
}

export interface Asset {
  id: Id;
  workspaceId: Id;
  jobId: Id;
  kind: "image" | "video" | "audio";
  mime: string;
  bytes: number;
  createdAt: ISODate;
}

export interface Budget {
  scope: "generation" | "ads" | "premium";
  /** Abrechnungsmonat, z. B. "2026-12" (Europe/Vienna). */
  period: string;
  softCapCents: number;
  hardCapCents: number;
  spentCents: number;
  /** Geschätzte Kosten laufender Jobs (queued/running). */
  reservedCents: number;
}

/** Nie mit Klartext- oder Chiffre-Key; nur Anzeige-Metadaten. */
export interface AiKeyInfo {
  id: Id;
  workspaceId: Id;
  provider: AiProviderId;
  maskedKey: string;
  status: "untested" | "valid" | "invalid";
  lastTestedAt: ISODate | null;
  lastTestMessage: string | null;
}

export interface SocialAccount {
  id: Id;
  workspaceId: Id;
  platform: SocialPlatform;
  /** "sandbox" = Mock-Konto ohne echte Veröffentlichung. */
  mode: "live" | "sandbox";
  handle: string;
  status: "connected" | "expired";
  tokenExpiresAt: ISODate | null;
  connectedAt: ISODate;
}

export type PostStatus = "draft" | "in_review" | "approved" | "scheduled" | "posting" | "posted" | "failed" | "removed";

export interface Post {
  id: Id;
  workspaceId: Id;
  suggestionId: Id | null;
  platform: SocialPlatform;
  caption: string;
  mediaAssetId: Id | null;
  mediaKind: MediaKind;
  status: PostStatus;
  scheduledAt: ISODate | null;
  postedAt: ISODate | null;
  externalId: string | null;
  externalUrl: string | null;
  /** Mock-Konto: nichts wurde wirklich veröffentlicht. */
  sandbox: boolean;
  errorMessage: string | null;
  attempts: number;
  retryAt: ISODate | null;
  createdBy: Id;
  approvedBy: Id | null;
  createdAt: ISODate;
}

export interface SubscriptionPlan {
  id: string;
  months: PlanMonths;
  label: string;
  pricePerMonthCents: number;
  totalCents: number;
  highlights: string[];
  recommended?: boolean;
}
