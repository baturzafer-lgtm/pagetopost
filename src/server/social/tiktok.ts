import { defaultHttpOptions, pollUntil, ProviderError, requestJson } from "../ai/http";
import type { HttpOptions } from "../ai/types";
import { CAPABILITIES, PLATFORM_LABEL } from "./rules";
import type { SocialAdapter } from "./types";
import { form, formHeaders, tokensFrom } from "./util";

const API = "https://open.tiktokapis.com/v2";

/** TikTok Content Posting API (Direct Post per PULL_FROM_URL). Nicht auditierte Apps dürfen nur privat posten. */
export function tiktokAdapter(o: HttpOptions = defaultHttpOptions()): SocialAdapter {
  const key = () => process.env.TIKTOK_CLIENT_KEY ?? "";
  const secret = () => process.env.TIKTOK_CLIENT_SECRET ?? "";
  const token = (data: Record<string, string>) =>
    requestJson<{ access_token?: string; refresh_token?: string; expires_in?: number; open_id?: string }>(
      o, `${API}/oauth/token/`, { method: "POST", headers: formHeaders, body: form({ client_key: key(), client_secret: secret(), ...data }) }, secret(),
    );
  return {
    platform: "tiktok",
    label: PLATFORM_LABEL.tiktok,
    capabilities: CAPABILITIES.tiktok,
    envVars: ["TIKTOK_CLIENT_KEY", "TIKTOK_CLIENT_SECRET"],
    isConfigured: () => !!key() && !!secret(),
    authUrl: ({ state, redirectUri, codeChallenge }) =>
      `https://www.tiktok.com/v2/auth/authorize/?${form({ client_key: key(), scope: "user.info.basic,video.publish", response_type: "code", redirect_uri: redirectUri, state, code_challenge: codeChallenge, code_challenge_method: "S256" })}`,

    async connect({ code, redirectUri, codeVerifier }) {
      const res = await token({ code, grant_type: "authorization_code", redirect_uri: redirectUri, code_verifier: codeVerifier });
      const tokens = tokensFrom(res);
      const info = await requestJson<{ data?: { user?: { open_id?: string; display_name?: string } } }>(
        o, `${API}/user/info/?fields=open_id,display_name`, { headers: { Authorization: `Bearer ${tokens.accessToken}` } }, tokens.accessToken,
      );
      const user = info.data?.user;
      return { tokens, handle: user?.display_name ?? "TikTok", externalId: user?.open_id ?? res.open_id ?? "" };
    },

    async refresh({ tokens }) {
      if (!tokens.refreshToken) throw new ProviderError("Kein Refresh-Token vorhanden. Bitte neu verbinden.");
      return tokensFrom(await token({ grant_type: "refresh_token", refresh_token: tokens.refreshToken }), tokens.refreshToken);
    },

    async publish({ tokens }, { caption, media }) {
      if (!media || media.kind !== "video") throw new ProviderError("TikTok braucht ein Video.");
      const auth = { Authorization: `Bearer ${tokens.accessToken}`, "Content-Type": "application/json; charset=UTF-8" };
      const init = await requestJson<{ data?: { publish_id?: string }; error?: { code?: string; message?: string } }>(
        o, `${API}/post/publish/video/init/`,
        {
          method: "POST", headers: auth,
          body: JSON.stringify({
            post_info: { title: caption.slice(0, 2200), privacy_level: process.env.TIKTOK_PRIVACY_LEVEL || "SELF_ONLY" },
            source_info: { source: "PULL_FROM_URL", video_url: media.publicUrl },
          }),
        },
        tokens.accessToken,
      );
      const id = init.data?.publish_id;
      if (!id) throw new ProviderError(`TikTok hat den Auftrag abgelehnt${init.error?.message ? `: ${init.error.message.slice(0, 160)}` : "."}`);
      const postId = await pollUntil(
        o,
        async () => {
          const s = await requestJson<{ data?: { status?: string; fail_reason?: string; publicaly_available_post_id?: string[] } }>(
            o, `${API}/post/publish/status/fetch/`, { method: "POST", headers: auth, body: JSON.stringify({ publish_id: id }) }, tokens.accessToken,
          );
          if (s.data?.status === "FAILED") throw new ProviderError(`TikTok-Veröffentlichung fehlgeschlagen${s.data.fail_reason ? `: ${s.data.fail_reason}` : "."}`);
          return s.data?.status === "PUBLISH_COMPLETE" ? (s.data.publicaly_available_post_id?.[0] ?? id) : null;
        },
        "TikTok",
      );
      return { externalId: postId, url: null };
    },
  };
}
