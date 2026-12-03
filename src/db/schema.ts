import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const users = sqliteTable(
  "users",
  {
    id: text("id").primaryKey(),
    email: text("email").notNull(),
    name: text("name").notNull(),
    passwordHash: text("password_hash"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [uniqueIndex("users_email_idx").on(t.email)],
);

export const workspaces = sqliteTable("workspaces", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  ownerId: text("owner_id")
    .notNull()
    .references(() => users.id),
  createdAt: text("created_at").notNull(),
  styleMode: text("style_mode", { enum: ["auto", "manual"] }).notNull().default("auto"),
  styleTonality: text("style_tonality").notNull().default(""),
  stylePeople: text("style_people").notNull().default(""),
  styleRooms: text("style_rooms").notNull().default(""),
});

/** Ein Nutzer gehört im MVP zu genau einem Workspace (unique user_id). */
export const members = sqliteTable(
  "members",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["owner", "admin", "editor", "viewer"] }).notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [uniqueIndex("members_user_idx").on(t.userId), index("members_ws_idx").on(t.workspaceId)],
);

export const invites = sqliteTable(
  "invites",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: text("role", { enum: ["admin", "editor", "viewer"] }).notNull(),
    token: text("token").notNull(),
    invitedBy: text("invited_by")
      .notNull()
      .references(() => users.id),
    createdAt: text("created_at").notNull(),
    expiresAt: text("expires_at").notNull(),
    acceptedAt: text("accepted_at"),
  },
  (t) => [uniqueIndex("invites_token_idx").on(t.token), index("invites_ws_idx").on(t.workspaceId)],
);

export const siteSources = sqliteTable(
  "site_sources",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    language: text("language").notNull().default(""),
    textExcerpt: text("text_excerpt").notNull().default(""),
    headings: text("headings", { mode: "json" }).$type<string[]>().notNull().default([]),
    images: text("images", { mode: "json" }).$type<string[]>().notNull().default([]),
    linksFound: integer("links_found").notNull().default(0),
    status: text("status", { enum: ["pending", "crawling", "ready", "error"] }).notNull(),
    errorMessage: text("error_message"),
    lastCrawledAt: text("last_crawled_at"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("sources_ws_idx").on(t.workspaceId)],
);

export const contentSuggestions = sqliteTable(
  "content_suggestions",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    sourceId: text("source_id")
      .notNull()
      .references(() => siteSources.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["text", "image", "video"] }).notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    status: text("status", { enum: ["open", "accepted", "dismissed"] }).notNull().default("open"),
    origin: text("origin", { enum: ["rules", "llm"] }).notNull().default("rules"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("suggestions_ws_idx").on(t.workspaceId), index("suggestions_src_idx").on(t.sourceId)],
);

export const aiKeys = sqliteTable(
  "ai_keys",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    provider: text("provider", { enum: ["openai", "gemini", "replicate"] }).notNull(),
    /** AES-256-GCM, siehe src/server/crypto.ts. Verlässt nie den Server. */
    encryptedKey: text("encrypted_key").notNull(),
    maskedKey: text("masked_key").notNull(),
    status: text("status", { enum: ["untested", "valid", "invalid"] }).notNull().default("untested"),
    lastTestedAt: text("last_tested_at"),
    lastTestMessage: text("last_test_message"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [uniqueIndex("ai_keys_ws_provider_idx").on(t.workspaceId, t.provider)],
);

export const budgets = sqliteTable(
  "budgets",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    scope: text("scope", { enum: ["generation", "ads", "premium"] }).notNull(),
    softCapCents: integer("soft_cap_cents").notNull(),
    hardCapCents: integer("hard_cap_cents").notNull(),
  },
  (t) => [uniqueIndex("budgets_ws_scope_idx").on(t.workspaceId, t.scope)],
);

export const generationJobs = sqliteTable(
  "generation_jobs",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    suggestionId: text("suggestion_id").references(() => contentSuggestions.id, { onDelete: "set null" }),
    createdBy: text("created_by").notNull(),
    provider: text("provider", { enum: ["openai", "gemini", "replicate", "sandbox", "premium"] }).notNull(),
    kind: text("kind", { enum: ["image", "video"] }).notNull(),
    prompt: text("prompt").notNull(),
    status: text("status", { enum: ["queued", "running", "done", "failed"] }).notNull(),
    estimatedCents: integer("estimated_cents").notNull(),
    costCents: integer("cost_cents").notNull().default(0),
    errorMessage: text("error_message"),
    createdAt: text("created_at").notNull(),
    startedAt: text("started_at"),
    finishedAt: text("finished_at"),
  },
  (t) => [index("jobs_ws_idx").on(t.workspaceId, t.createdAt)],
);

export const assets = sqliteTable(
  "assets",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    jobId: text("job_id")
      .notNull()
      .references(() => generationJobs.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["image", "video", "audio"] }).notNull(),
    mime: text("mime").notNull(),
    storageKey: text("storage_key").notNull(),
    bytes: integer("bytes").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("assets_job_idx").on(t.jobId)],
);

/** Verbrauchs-Journal; der Monatsverbrauch ist die Summe je Workspace/Scope/Periode. */
export const usageEntries = sqliteTable(
  "usage_entries",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    scope: text("scope", { enum: ["generation", "ads", "premium"] }).notNull(),
    period: text("period").notNull(),
    costCents: integer("cost_cents").notNull(),
    jobId: text("job_id"),
    note: text("note").notNull().default(""),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("usage_ws_period_idx").on(t.workspaceId, t.scope, t.period)],
);

export const socialAccounts = sqliteTable(
  "social_accounts",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    platform: text("platform", { enum: ["instagram", "facebook", "tiktok", "youtube", "x"] }).notNull(),
    mode: text("mode", { enum: ["live", "sandbox"] }).notNull(),
    handle: text("handle").notNull(),
    /** Seiten-/Kanal-/Nutzer-ID bei der Plattform. */
    externalId: text("external_id").notNull(),
    /** AES-256-GCM-verschlüsseltes JSON (Access-/Refresh-Token), siehe src/server/crypto.ts. */
    encryptedTokens: text("encrypted_tokens").notNull(),
    status: text("status", { enum: ["connected", "expired"] }).notNull().default("connected"),
    tokenExpiresAt: text("token_expires_at"),
    connectedAt: text("connected_at").notNull(),
  },
  (t) => [uniqueIndex("social_ws_platform_idx").on(t.workspaceId, t.platform)],
);

/** Kurzlebige OAuth-States (CSRF-Schutz + PKCE-Verifier). Werden beim Abschluss gelöscht. */
export const oauthStates = sqliteTable("oauth_states", {
  state: text("state").primaryKey(),
  workspaceId: text("workspace_id").notNull(),
  userId: text("user_id").notNull(),
  platform: text("platform").notNull(),
  codeVerifier: text("code_verifier").notNull(),
  expiresAt: text("expires_at").notNull(),
});

export const posts = sqliteTable(
  "posts",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    suggestionId: text("suggestion_id").references(() => contentSuggestions.id, { onDelete: "set null" }),
    platform: text("platform", { enum: ["instagram", "facebook", "tiktok", "youtube", "x"] }).notNull(),
    caption: text("caption").notNull(),
    mediaAssetId: text("media_asset_id").references(() => assets.id, { onDelete: "set null" }),
    status: text("status", { enum: ["draft", "in_review", "approved", "scheduled", "posting", "posted", "failed", "removed"] }).notNull(),
    scheduledAt: text("scheduled_at"),
    postedAt: text("posted_at"),
    externalId: text("external_id"),
    externalUrl: text("external_url"),
    sandbox: integer("sandbox", { mode: "boolean" }).notNull().default(false),
    errorMessage: text("error_message"),
    attempts: integer("attempts").notNull().default(0),
    retryAt: text("retry_at"),
    createdBy: text("created_by").notNull(),
    approvedBy: text("approved_by"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [index("posts_ws_idx").on(t.workspaceId, t.createdAt), index("posts_due_idx").on(t.status, t.scheduledAt)],
);

export const postEvents = sqliteTable(
  "post_events",
  {
    id: text("id").primaryKey(),
    postId: text("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    at: text("at").notNull(),
    kind: text("kind").notNull(),
    message: text("message").notNull(),
  },
  (t) => [index("post_events_post_idx").on(t.postId, t.at)],
);

/** Abo je Workspace. Ohne Zeile gilt der Testzeitraum ab Anlage des Workspace. */
export const subscriptions = sqliteTable("subscriptions", {
  workspaceId: text("workspace_id")
    .primaryKey()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  source: text("source", { enum: ["stripe", "dev"] }).notNull(),
  status: text("status", { enum: ["active", "past_due", "canceled", "incomplete"] }).notNull(),
  planMonths: integer("plan_months"),
  currentPeriodEnd: text("current_period_end"),
  cancelAtPeriodEnd: integer("cancel_at_period_end", { mode: "boolean" }).notNull().default(false),
  stripeCustomerId: text("stripe_customer_id"),
  stripeSubscriptionId: text("stripe_subscription_id"),
  lastEventAt: integer("last_event_at").notNull().default(0),
  updatedAt: text("updated_at").notNull(),
});

/** Verarbeitete Stripe-Events (Idempotenz). */
export const stripeEvents = sqliteTable("stripe_events", {
  id: text("id").primaryKey(),
  type: text("type").notNull(),
  processedAt: text("processed_at").notNull(),
});

/** Journal der kostenpflichtigen Premium-Leistungen. Umfang, Modell und Preis sind der bestätigte Stand zum Zeitpunkt des Auftrags. */
export const premiumOrders = sqliteTable(
  "premium_orders",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    jobId: text("job_id")
      .notNull()
      .references(() => generationJobs.id, { onDelete: "cascade" }),
    serviceId: text("service_id").notNull(),
    serviceLabel: text("service_label").notNull(),
    scopeText: text("scope_text").notNull(),
    model: text("model").notNull(),
    quantity: integer("quantity").notNull(),
    unitCents: integer("unit_cents").notNull(),
    totalCents: integer("total_cents").notNull(),
    confirmedBy: text("confirmed_by").notNull(),
    confirmedAt: text("confirmed_at").notNull(),
  },
  (t) => [uniqueIndex("premium_job_idx").on(t.jobId), index("premium_ws_idx").on(t.workspaceId, t.confirmedAt)],
);
