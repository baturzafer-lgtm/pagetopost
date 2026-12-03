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
