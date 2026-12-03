import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { HttpOptions } from "../ai/types";
import { metaAdapter } from "./meta";
import { sandboxSocialAdapter } from "./sandbox";
import { checkPostFit } from "./rules";
import { tiktokAdapter } from "./tiktok";
import type { PublishMedia } from "./types";
import { pkcePair } from "./util";
import { xAdapter } from "./x";
import { youtubeAdapter } from "./youtube";

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
type Call = { url: string; init: RequestInit };
function http(handler: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const opts: HttpOptions = {
    fetch: (async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init: init ?? {} });
      return handler(String(url), init ?? {});
    }) as unknown as typeof fetch,
    pollMs: 1, timeoutMs: 2000, maxDownloadBytes: 1024 * 1024,
  };
  return { opts, calls };
}
const body = (c: Call) => String(c.init.body);
const media = (kind: "image" | "video"): PublishMedia => ({ kind, mime: kind === "image" ? "image/png" : "video/mp4", data: Buffer.from("DATA"), publicUrl: "https://app.example/api/public-media/abc" });
const redirectUri = "https://app.example/api/social/callback/x";

const ENV = ["META_APP_ID", "META_APP_SECRET", "TIKTOK_CLIENT_KEY", "TIKTOK_CLIENT_SECRET", "YOUTUBE_CLIENT_ID", "YOUTUBE_CLIENT_SECRET", "X_CLIENT_ID", "X_CLIENT_SECRET"];
beforeEach(() => ENV.forEach((k) => (process.env[k] = `test-${k}`)));
afterEach(() => ENV.forEach((k) => delete process.env[k]));

describe("Konfiguration per Env", () => {
  it("echte Adapter sind nur mit Credentials aktiv", () => {
    expect(metaAdapter("facebook").isConfigured()).toBe(true);
    ENV.forEach((k) => delete process.env[k]);
    for (const a of [metaAdapter("facebook"), metaAdapter("instagram"), tiktokAdapter(), youtubeAdapter(), xAdapter()]) expect(a.isConfigured()).toBe(false);
    expect(sandboxSocialAdapter("x").isConfigured()).toBe(true);
  });
  it("PKCE-Challenge ist S256 des Verifiers", async () => {
    const { verifier, challenge } = pkcePair();
    const { createHash } = await import("node:crypto");
    expect(challenge).toBe(createHash("sha256").update(verifier).digest("base64url"));
  });
});

describe("Meta (Facebook/Instagram)", () => {
  it("Auth-URL mit Scopes, State und Redirect", () => {
    const url = new URL(metaAdapter("facebook").authUrl({ state: "S1", redirectUri, codeChallenge: "c" }));
    expect(url.hostname).toBe("www.facebook.com");
    expect(url.searchParams.get("state")).toBe("S1");
    expect(url.searchParams.get("scope")).toContain("pages_manage_posts");
    expect(new URL(metaAdapter("instagram").authUrl({ state: "S", redirectUri, codeChallenge: "c" })).searchParams.get("scope")).toContain("instagram_content_publish");
  });

  const connectHandler = (url: string) => {
    if (url.includes("fb_exchange_token")) return json({ access_token: "LONG" });
    if (url.includes("/oauth/access_token")) return json({ access_token: "SHORT" });
    return json({ data: [{ id: "PAGE1", name: "Café Seite", access_token: "PAGETOKEN", instagram_business_account: { id: "IG1", username: "cafe.sonne" } }] });
  };
  it("connect: tauscht Code, nimmt Seiten-Token bzw. IG-Konto", async () => {
    const fb = await metaAdapter("facebook", http(connectHandler).opts).connect({ code: "C", redirectUri, codeVerifier: "v" });
    expect(fb).toMatchObject({ handle: "Café Seite", externalId: "PAGE1", tokens: { accessToken: "PAGETOKEN" } });
    const ig = await metaAdapter("instagram", http(connectHandler).opts).connect({ code: "C", redirectUri, codeVerifier: "v" });
    expect(ig).toMatchObject({ handle: "@cafe.sonne", externalId: "IG1" });
  });
  it("connect: ohne Seite bzw. ohne IG-Konto gibt es verständliche Fehler", async () => {
    const empty = (url: string) => (url.includes("access_token=") && url.includes("me/accounts") ? json({ data: [] }) : connectHandler(url));
    await expect(metaAdapter("facebook", http(empty).opts).connect({ code: "C", redirectUri, codeVerifier: "v" })).rejects.toThrow(/Facebook-Seite/);
    const noIg = (url: string) => (url.includes("me/accounts") ? json({ data: [{ id: "P", name: "N", access_token: "T" }] }) : connectHandler(url));
    await expect(metaAdapter("instagram", http(noIg).opts).connect({ code: "C", redirectUri, codeVerifier: "v" })).rejects.toThrow(/Instagram-Business/);
  });
  it("Facebook: Text, Foto, Video und Löschen", async () => {
    const h = http((url) => (url.endsWith("/photos") ? json({ post_id: "P_1" }) : json({ id: "P_2" })));
    const a = metaAdapter("facebook", h.opts);
    const ref = { tokens: { accessToken: "PT" }, externalId: "PAGE1" };
    expect((await a.publish(ref, { caption: "Hallo", media: null })).externalId).toBe("P_2");
    expect(body(h.calls[0])).toContain("message=Hallo");
    expect((await a.publish(ref, { caption: "Bild", media: media("image") })).externalId).toBe("P_1");
    expect(body(h.calls[1])).toContain("url=https%3A%2F%2Fapp.example");
    await a.publish(ref, { caption: "Video", media: media("video") });
    expect(h.calls[2].url).toContain("/PAGE1/videos");
    await a.remove!(ref, "P_1");
    expect(h.calls[3]).toMatchObject({ init: { method: "DELETE" } });
  });
  it("Instagram: Container → Status → Veröffentlichen; Reels für Video; Löschen nicht möglich", async () => {
    const h = http((url, init) => {
      if (url.includes("/media_publish")) return json({ id: "M1" });
      if (url.includes("/media") && init.method === "POST") return json({ id: "C1" });
      if (url.includes("status_code")) return json({ status_code: "FINISHED" });
      return json({ permalink: "https://instagram.com/p/x" });
    });
    const a = metaAdapter("instagram", h.opts);
    const ref = { tokens: { accessToken: "PT" }, externalId: "IG1" };
    expect(await a.publish(ref, { caption: "c", media: media("video") })).toEqual({ externalId: "M1", url: "https://instagram.com/p/x" });
    expect(body(h.calls[0])).toContain("media_type=REELS");
    await expect(a.publish(ref, { caption: "c", media: null })).rejects.toThrow(/Bild oder Video/);
    await expect(a.remove!(ref, "M1")).rejects.toThrow(/nicht/);
  });
  it("Token erscheint nicht in Fehlermeldungen", async () => {
    const a = metaAdapter("facebook", http(() => json({ error: { message: "Invalid OAuth access token PAGETOKEN-SECRET" } }, 400)).opts);
    await expect(a.publish({ tokens: { accessToken: "PAGETOKEN-SECRET" }, externalId: "P" }, { caption: "x", media: null })).rejects.not.toThrow(/PAGETOKEN-SECRET/);
  });
});

describe("TikTok", () => {
  it("Auth-URL mit PKCE; connect und refresh", async () => {
    const a = tiktokAdapter(http((url) => (url.includes("user/info") ? json({ data: { user: { open_id: "OID", display_name: "Café" } } }) : json({ access_token: "AT", refresh_token: "RT", expires_in: 86400 }))).opts);
    const u = new URL(a.authUrl({ state: "S", redirectUri, codeChallenge: "CH" }));
    expect(u.searchParams.get("client_key")).toBe("test-TIKTOK_CLIENT_KEY");
    expect(u.searchParams.get("code_challenge_method")).toBe("S256");
    const p = await a.connect({ code: "C", redirectUri, codeVerifier: "V" });
    expect(p).toMatchObject({ handle: "Café", externalId: "OID", tokens: { accessToken: "AT", refreshToken: "RT" } });
    expect(p.tokens.expiresAt).toBeTruthy();
    expect((await a.refresh!({ tokens: p.tokens, externalId: "OID" })).refreshToken).toBe("RT");
  });
  it("Veröffentlichen per URL, Status-Polling, nur Video", async () => {
    let polls = 0;
    const h = http((url) => (url.includes("/init/") ? json({ data: { publish_id: "PUB1" } }) : json({ data: { status: ++polls < 2 ? "PROCESSING_DOWNLOAD" : "PUBLISH_COMPLETE", publicaly_available_post_id: ["7001"] } })));
    const a = tiktokAdapter(h.opts);
    const ref = { tokens: { accessToken: "AT" }, externalId: "OID" };
    expect((await a.publish(ref, { caption: "Hi", media: media("video") })).externalId).toBe("7001");
    expect(JSON.parse(body(h.calls[0]))).toMatchObject({ post_info: { privacy_level: "SELF_ONLY" }, source_info: { source: "PULL_FROM_URL", video_url: "https://app.example/api/public-media/abc" } });
    await expect(a.publish(ref, { caption: "x", media: media("image") })).rejects.toThrow(/Video/);
    const failing = tiktokAdapter(http((url) => (url.includes("/init/") ? json({ data: { publish_id: "P" } }) : json({ data: { status: "FAILED", fail_reason: "spam_risk" } }))).opts);
    await expect(failing.publish(ref, { caption: "x", media: media("video") })).rejects.toThrow(/spam_risk/);
  });
});

describe("YouTube", () => {
  it("Auth-URL offline + PKCE, connect findet Kanal", async () => {
    const a = youtubeAdapter(http((url) => (url.includes("youtube/v3/channels") ? json({ items: [{ id: "UC1", snippet: { title: "Café-Kanal" } }] }) : json({ access_token: "AT", refresh_token: "RT", expires_in: 3600 }))).opts);
    const u = new URL(a.authUrl({ state: "S", redirectUri, codeChallenge: "CH" }));
    expect(u.searchParams.get("access_type")).toBe("offline");
    expect(u.searchParams.get("scope")).toContain("youtube.upload");
    expect(await a.connect({ code: "C", redirectUri, codeVerifier: "V" })).toMatchObject({ handle: "Café-Kanal", externalId: "UC1" });
  });
  it("Resumable Upload und Löschen; fremde Upload-Adresse wird abgelehnt", async () => {
    const h = http((url, init) => {
      if (url.includes("uploadType=resumable")) return json({}, 200, { location: "https://www.googleapis.com/upload/youtube/v3/videos?upload_id=U1" });
      if (init.method === "PUT") return json({ id: "VID1" });
      return new Response(null, { status: 204 });
    });
    const a = youtubeAdapter(h.opts);
    const ref = { tokens: { accessToken: "AT" }, externalId: "UC1" };
    const r = await a.publish(ref, { caption: "Titel\nBeschreibung", media: media("video") });
    expect(r).toEqual({ externalId: "VID1", url: "https://www.youtube.com/watch?v=VID1" });
    expect(JSON.parse(body(h.calls[0])).snippet).toMatchObject({ title: "Titel", description: "Beschreibung" });
    await a.remove!(ref, "VID1");
    expect(h.calls.at(-1)).toMatchObject({ init: { method: "DELETE" } });
    const evil = youtubeAdapter(http(() => json({}, 200, { location: "https://evil.example/up" })).opts);
    await expect(evil.publish(ref, { caption: "x", media: media("video") })).rejects.toThrow(/Upload-Adresse/);
  });
});

describe("X", () => {
  it("Auth-URL, connect mit Basic-Auth, Text-Tweet, Bild-Tweet, Löschen", async () => {
    const h = http((url) => {
      if (url.endsWith("/oauth2/token")) return json({ access_token: "AT", refresh_token: "RT", expires_in: 7200 });
      if (url.endsWith("/users/me")) return json({ data: { id: "U1", username: "cafe" } });
      if (url.endsWith("/media/upload")) return json({ data: { id: "MED1" } });
      if (url.endsWith("/tweets")) return json({ data: { id: "T1" } });
      return json({ data: { deleted: true } });
    });
    const a = xAdapter(h.opts);
    expect(new URL(a.authUrl({ state: "S", redirectUri, codeChallenge: "CH" })).searchParams.get("scope")).toContain("tweet.write");
    const p = await a.connect({ code: "C", redirectUri, codeVerifier: "V" });
    expect(p).toMatchObject({ handle: "@cafe", externalId: "U1" });
    expect((h.calls[0].init.headers as Record<string, string>).Authorization).toMatch(/^Basic /);
    const ref = { tokens: p.tokens, externalId: "U1" };
    expect((await a.publish(ref, { caption: "Hallo", media: null })).url).toBe("https://x.com/i/status/T1");
    await a.publish(ref, { caption: "Bild", media: media("image") });
    expect(JSON.parse(body(h.calls.at(-1)!)).media.media_ids).toEqual(["MED1"]);
    await expect(a.publish(ref, { caption: "x", media: media("video") })).rejects.toThrow(/Bilder/);
    await a.remove!(ref, "T1");
    expect(h.calls.at(-1)).toMatchObject({ init: { method: "DELETE" } });
  });
});

describe("Sandbox-Kanal und Plattformregeln", () => {
  it("Mock veröffentlicht nur zum Schein", async () => {
    const a = sandboxSocialAdapter("tiktok");
    expect((await a.publish({ tokens: { accessToken: "sandbox" }, externalId: "m" }, { caption: "x", media: null })).externalId).toMatch(/^mock_/);
    expect(() => a.authUrl({ state: "s", redirectUri, codeChallenge: "c" })).toThrow();
  });
  it("checkPostFit", () => {
    const img = { kind: "image", mime: "image/png" } as const;
    const svg = { kind: "image", mime: "image/svg+xml" } as const;
    const vid = { kind: "video", mime: "video/mp4" } as const;
    expect(checkPostFit("instagram", "x", null, false)).toMatch(/braucht/);
    expect(checkPostFit("tiktok", "x", img, false)).toMatch(/keine Bilder/);
    expect(checkPostFit("x", "x", vid, false)).toMatch(/keine Videos/);
    expect(checkPostFit("x", "a".repeat(281), null, false)).toMatch(/zu lang/);
    expect(checkPostFit("facebook", "x", svg, false)).toMatch(/Sandbox/);
    expect(checkPostFit("facebook", "x", svg, true)).toBeNull();
    expect(checkPostFit("facebook", "x", null, false)).toBeNull();
    expect(checkPostFit("youtube", "x", vid, false)).toBeNull();
    expect(checkPostFit("x", "  ", null, false)).toMatch(/Text oder/);
  });
});
