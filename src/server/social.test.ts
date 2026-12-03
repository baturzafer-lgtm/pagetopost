import { beforeEach, describe, expect, it, vi } from "vitest";
import { openDb, schema } from "@/db";

let db: ReturnType<typeof openDb>;
vi.mock("@/db", async (orig) => {
  const mod = await orig<typeof import("@/db")>();
  return { ...mod, getDb: () => db };
});

import { beginConnect, completeConnect, connectSandbox, disconnect, listAccounts, loadPublishTarget } from "./social";
import type { SocialAdapter } from "./social/types";
import { registerUser } from "./users";
import { createWorkspace } from "./workspaces";

const adapter = (over: Partial<SocialAdapter> = {}): SocialAdapter => ({
  platform: "x", label: "X", capabilities: { image: true, video: false, textOnly: true, delete: true, maxCaption: 280 }, envVars: ["X_CLIENT_ID"],
  isConfigured: () => true,
  authUrl: ({ state, codeChallenge }) => `https://x.example/auth?state=${state}&cc=${codeChallenge}`,
  connect: vi.fn(async () => ({ tokens: { accessToken: "AT-GEHEIM", refreshToken: "RT-GEHEIM" }, handle: "@cafe", externalId: "U1" })),
  publish: vi.fn(),
  ...over,
});

let ctx: { userId: string; role: "owner" | "viewer" | "admin"; workspaceId: string };
beforeEach(async () => {
  db = openDb(":memory:");
  const u = await registerUser({ email: "a@x.de", name: "A", password: "geheim123" });
  const ws = createWorkspace(u.id, "Café");
  if (!ws.ok) throw new Error();
  ctx = { userId: u.id, role: "owner", workspaceId: ws.value.id };
});

async function connectLive(a = adapter()) {
  const begin = beginConnect(ctx, "x", a);
  if (!begin.ok) throw new Error(begin.error);
  const state = new URL(begin.value.url).searchParams.get("state")!;
  return { state, res: await completeConnect(ctx, "x", state, "CODE", a), a };
}

describe("OAuth-Connect", () => {
  it("läuft mit State + PKCE, speichert Tokens nur verschlüsselt", async () => {
    const { res, a } = await connectLive();
    expect(res.ok).toBe(true);
    expect(a.connect).toHaveBeenCalledWith(expect.objectContaining({ code: "CODE", codeVerifier: expect.any(String), redirectUri: expect.stringContaining("/api/social/callback/x") }));
    const row = db.select().from(schema.socialAccounts).all()[0];
    expect(row.encryptedTokens).not.toContain("GEHEIM");
    expect(JSON.stringify(listAccounts(ctx.workspaceId))).not.toContain("GEHEIM");
    expect(listAccounts(ctx.workspaceId)[0]).toMatchObject({ platform: "x", mode: "live", handle: "@cafe", status: "connected" });
  });
  it("State ist einmalig und an Nutzer/Plattform gebunden", async () => {
    const { state, a } = await connectLive();
    expect((await completeConnect(ctx, "x", state, "CODE", a)).ok).toBe(false);
    const b = beginConnect(ctx, "x", adapter());
    const st = new URL((b as { ok: true; value: { url: string } }).value.url).searchParams.get("state")!;
    expect((await completeConnect({ ...ctx, userId: "anderer" }, "x", st, "C", adapter())).ok).toBe(false);
    const b2 = beginConnect(ctx, "x", adapter());
    const st2 = new URL((b2 as { ok: true; value: { url: string } }).value.url).searchParams.get("state")!;
    expect((await completeConnect(ctx, "tiktok", st2, "C", adapter())).ok).toBe(false);
    expect((await completeConnect(ctx, "x", "erfunden", "C", adapter())).ok).toBe(false);
  });
  it("abgelaufener State wird abgelehnt", async () => {
    const b = beginConnect(ctx, "x", adapter());
    const st = new URL((b as { ok: true; value: { url: string } }).value.url).searchParams.get("state")!;
    db.update(schema.oauthStates).set({ expiresAt: new Date(Date.now() - 1000).toISOString() }).run();
    expect((await completeConnect(ctx, "x", st, "C", adapter())).ok).toBe(false);
  });
  it("ohne Developer-App klare Meldung; nur Admin/Owner", () => {
    const r = beginConnect(ctx, "x", adapter({ isConfigured: () => false }));
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("X_CLIENT_ID") });
    expect(beginConnect({ ...ctx, role: "viewer" }, "x", adapter()).ok).toBe(false);
    expect(connectSandbox("viewer", ctx.workspaceId, "x").ok).toBe(false);
    expect(disconnect("viewer", ctx.workspaceId, "x").ok).toBe(false);
  });
  it("Adapter-Fehler werden gemeldet, nichts gespeichert", async () => {
    const a = adapter({ connect: vi.fn(async () => { throw new Error("Kein Konto"); }) });
    const { res } = await connectLive(a);
    expect(res).toEqual({ ok: false, error: "Kein Konto" });
    expect(listAccounts(ctx.workspaceId)).toHaveLength(0);
  });
});

describe("Mock-Kanal und Trennen", () => {
  it("verbindet als Mock, ersetzt, trennt", () => {
    const r = connectSandbox("owner", ctx.workspaceId, "tiktok");
    expect(r).toMatchObject({ ok: true, value: { mode: "sandbox", handle: "mock-tiktok" } });
    connectSandbox("owner", ctx.workspaceId, "tiktok");
    expect(listAccounts(ctx.workspaceId)).toHaveLength(1);
    disconnect("owner", ctx.workspaceId, "tiktok");
    expect(listAccounts(ctx.workspaceId)).toHaveLength(0);
  });
});

describe("loadPublishTarget", () => {
  it("nicht verbunden", async () => {
    expect(await loadPublishTarget(ctx.workspaceId, "x")).toMatchObject({ ok: false });
  });
  it("entschlüsselt und erneuert ablaufende Tokens", async () => {
    const a = adapter({ refresh: vi.fn(async () => ({ accessToken: "NEU", refreshToken: "RT2", expiresAt: new Date(Date.now() + 3600_000).toISOString() })) });
    await connectLive(a);
    expect(await loadPublishTarget(ctx.workspaceId, "x", a)).toMatchObject({ ok: true, value: { ref: { tokens: { accessToken: "AT-GEHEIM" } }, sandbox: false } });
    const { encryptSecret } = await import("./crypto");
    db.update(schema.socialAccounts).set({
      encryptedTokens: encryptSecret(JSON.stringify({ accessToken: "ALT", refreshToken: "RT", expiresAt: new Date(Date.now() + 60_000).toISOString() }), `${ctx.workspaceId}:social:x`),
    }).run();
    const r = await loadPublishTarget(ctx.workspaceId, "x", a);
    expect(r).toMatchObject({ ok: true, value: { ref: { tokens: { accessToken: "NEU" } } } });
    expect(a.refresh).toHaveBeenCalledTimes(1);
  });
  it("Refresh-Fehler markiert das Konto als abgelaufen", async () => {
    const a = adapter({ refresh: vi.fn(async () => { throw new Error("nope"); }) });
    await connectLive(a);
    const { encryptSecret } = await import("./crypto");
    db.update(schema.socialAccounts).set({
      encryptedTokens: encryptSecret(JSON.stringify({ accessToken: "ALT", refreshToken: "RT", expiresAt: new Date(Date.now() + 60_000).toISOString() }), `${ctx.workspaceId}:social:x`),
    }).run();
    const r = await loadPublishTarget(ctx.workspaceId, "x", a);
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("abgelaufen") });
    expect(listAccounts(ctx.workspaceId)[0].status).toBe("expired");
    expect(await loadPublishTarget(ctx.workspaceId, "x", a)).toMatchObject({ ok: false });
  });
});
