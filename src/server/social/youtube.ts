import { defaultHttpOptions, ProviderError, request, requestJson } from "../ai/http";
import type { HttpOptions } from "../ai/types";
import { CAPABILITIES, PLATFORM_LABEL } from "./rules";
import type { SocialAdapter } from "./types";
import { form, formHeaders, tokensFrom } from "./util";

/** YouTube Data API v3: Upload per Resumable-Upload (Kurzvideos/Shorts). */
export function youtubeAdapter(o: HttpOptions = defaultHttpOptions()): SocialAdapter {
  const id = () => process.env.YOUTUBE_CLIENT_ID ?? "";
  const secret = () => process.env.YOUTUBE_CLIENT_SECRET ?? "";
  const token = (data: Record<string, string>) =>
    requestJson<{ access_token?: string; refresh_token?: string; expires_in?: number }>(
      o, "https://oauth2.googleapis.com/token", { method: "POST", headers: formHeaders, body: form({ client_id: id(), client_secret: secret(), ...data }) }, secret(),
    );
  return {
    platform: "youtube",
    label: PLATFORM_LABEL.youtube,
    capabilities: CAPABILITIES.youtube,
    envVars: ["YOUTUBE_CLIENT_ID", "YOUTUBE_CLIENT_SECRET"],
    isConfigured: () => !!id() && !!secret(),
    authUrl: ({ state, redirectUri, codeChallenge }) =>
      `https://accounts.google.com/o/oauth2/v2/auth?${form({ client_id: id(), redirect_uri: redirectUri, response_type: "code", scope: "https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly", access_type: "offline", prompt: "consent", state, code_challenge: codeChallenge, code_challenge_method: "S256" })}`,

    async connect({ code, redirectUri, codeVerifier }) {
      const tokens = tokensFrom(await token({ code, grant_type: "authorization_code", redirect_uri: redirectUri, code_verifier: codeVerifier }));
      const ch = await requestJson<{ items?: { id: string; snippet?: { title?: string } }[] }>(
        o, "https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", { headers: { Authorization: `Bearer ${tokens.accessToken}` } }, tokens.accessToken,
      );
      const channel = ch.items?.[0];
      if (!channel) throw new ProviderError("Zu diesem Google-Konto gehört kein YouTube-Kanal.");
      return { tokens, handle: channel.snippet?.title ?? "YouTube-Kanal", externalId: channel.id };
    },

    async refresh({ tokens }) {
      if (!tokens.refreshToken) throw new ProviderError("Kein Refresh-Token vorhanden. Bitte neu verbinden.");
      return tokensFrom(await token({ grant_type: "refresh_token", refresh_token: tokens.refreshToken }), tokens.refreshToken);
    },

    async publish({ tokens }, { caption, media }) {
      if (!media || media.kind !== "video") throw new ProviderError("YouTube braucht ein Video.");
      const [first, ...rest] = caption.split("\n");
      const title = (first || "Neues Video").slice(0, 100);
      const start = await request(
        o, "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
        {
          method: "POST",
          headers: { Authorization: `Bearer ${tokens.accessToken}`, "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": media.mime, "X-Upload-Content-Length": String(media.data.length) },
          body: JSON.stringify({ snippet: { title, description: rest.join("\n").trim() || caption }, status: { privacyStatus: process.env.YOUTUBE_PRIVACY_STATUS || "public", selfDeclaredMadeForKids: false } }),
        },
        tokens.accessToken,
      );
      const location = start.headers.get("location");
      if (!location || !location.startsWith("https://www.googleapis.com/")) throw new ProviderError("YouTube hat keine Upload-Adresse geliefert.");
      const done = await requestJson<{ id?: string }>(
        o, location, { method: "PUT", headers: { Authorization: `Bearer ${tokens.accessToken}`, "Content-Type": media.mime }, body: new Uint8Array(media.data) }, tokens.accessToken,
      );
      if (!done.id) throw new ProviderError("YouTube hat keine Video-ID geliefert.");
      return { externalId: done.id, url: `https://www.youtube.com/watch?v=${done.id}` };
    },

    async remove({ tokens }, externalPostId) {
      await request(o, `https://www.googleapis.com/youtube/v3/videos?id=${encodeURIComponent(externalPostId)}`, { method: "DELETE", headers: { Authorization: `Bearer ${tokens.accessToken}` } }, tokens.accessToken);
    },
  };
}
