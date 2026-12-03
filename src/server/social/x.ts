import { defaultHttpOptions, ProviderError, request, requestJson } from "../ai/http";
import type { HttpOptions } from "../ai/types";
import { CAPABILITIES, PLATFORM_LABEL } from "./rules";
import type { SocialAdapter } from "./types";
import { form, formHeaders, tokensFrom } from "./util";

const API = "https://api.x.com/2";

/** X API v2 mit OAuth 2.0 (PKCE). Text und Bild; Video wird in dieser Version nicht unterstützt. */
export function xAdapter(o: HttpOptions = defaultHttpOptions()): SocialAdapter {
  const id = () => process.env.X_CLIENT_ID ?? "";
  const secret = () => process.env.X_CLIENT_SECRET ?? "";
  const token = (data: Record<string, string>) =>
    requestJson<{ access_token?: string; refresh_token?: string; expires_in?: number }>(
      o, `${API}/oauth2/token`,
      { method: "POST", headers: { ...formHeaders, Authorization: `Basic ${Buffer.from(`${id()}:${secret()}`).toString("base64")}` }, body: form({ client_id: id(), ...data }) },
      secret(),
    );
  return {
    platform: "x",
    label: PLATFORM_LABEL.x,
    capabilities: CAPABILITIES.x,
    envVars: ["X_CLIENT_ID", "X_CLIENT_SECRET"],
    isConfigured: () => !!id() && !!secret(),
    authUrl: ({ state, redirectUri, codeChallenge }) =>
      `https://x.com/i/oauth2/authorize?${form({ response_type: "code", client_id: id(), redirect_uri: redirectUri, scope: "tweet.read tweet.write users.read media.write offline.access", state, code_challenge: codeChallenge, code_challenge_method: "S256" })}`,

    async connect({ code, redirectUri, codeVerifier }) {
      const tokens = tokensFrom(await token({ code, grant_type: "authorization_code", redirect_uri: redirectUri, code_verifier: codeVerifier }));
      const me = await requestJson<{ data?: { id: string; username?: string } }>(o, `${API}/users/me`, { headers: { Authorization: `Bearer ${tokens.accessToken}` } }, tokens.accessToken);
      if (!me.data?.id) throw new ProviderError("X hat kein Konto geliefert.");
      return { tokens, handle: `@${me.data.username ?? me.data.id}`, externalId: me.data.id };
    },

    async refresh({ tokens }) {
      if (!tokens.refreshToken) throw new ProviderError("Kein Refresh-Token vorhanden. Bitte neu verbinden.");
      return tokensFrom(await token({ grant_type: "refresh_token", refresh_token: tokens.refreshToken }), tokens.refreshToken);
    },

    async publish({ tokens }, { caption, media }) {
      if (media && media.kind !== "image") throw new ProviderError("X unterstützt in dieser App nur Bilder.");
      const auth = { Authorization: `Bearer ${tokens.accessToken}` };
      let mediaId: string | undefined;
      if (media) {
        const fd = new FormData();
        fd.set("media", new Blob([new Uint8Array(media.data)], { type: media.mime }), "bild");
        fd.set("media_category", "tweet_image");
        const up = await requestJson<{ data?: { id?: string } }>(o, `${API}/media/upload`, { method: "POST", headers: auth, body: fd }, tokens.accessToken);
        mediaId = up.data?.id;
        if (!mediaId) throw new ProviderError("X hat das Bild nicht angenommen.");
      }
      const res = await requestJson<{ data?: { id?: string } }>(
        o, `${API}/tweets`,
        { method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify({ text: caption, ...(mediaId ? { media: { media_ids: [mediaId] } } : {}) }) },
        tokens.accessToken,
      );
      if (!res.data?.id) throw new ProviderError("X hat keine Beitrags-ID geliefert.");
      return { externalId: res.data.id, url: `https://x.com/i/status/${res.data.id}` };
    },

    async remove({ tokens }, externalPostId) {
      await request(o, `${API}/tweets/${encodeURIComponent(externalPostId)}`, { method: "DELETE", headers: { Authorization: `Bearer ${tokens.accessToken}` } }, tokens.accessToken);
    },
  };
}
