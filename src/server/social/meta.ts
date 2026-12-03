import { defaultHttpOptions, pollUntil, ProviderError, requestJson } from "../ai/http";
import type { HttpOptions } from "../ai/types";
import { CAPABILITIES, PLATFORM_LABEL } from "./rules";
import type { SocialAdapter } from "./types";
import { form, formHeaders } from "./util";

const version = () => process.env.META_GRAPH_VERSION || "v21.0";
const graph = (path: string) => `https://graph.facebook.com/${version()}${path}`;

const SCOPES = {
  facebook: "pages_show_list,pages_manage_posts,pages_read_engagement",
  instagram: "instagram_basic,instagram_content_publish,pages_show_list,pages_read_engagement",
};

type Page = { id: string; name: string; access_token: string; instagram_business_account?: { id: string; username?: string } };

/** Facebook-Seite oder Instagram-Business-Konto über eine Meta-App (Facebook Login). */
export function metaAdapter(platform: "facebook" | "instagram", o: HttpOptions = defaultHttpOptions()): SocialAdapter {
  const appId = () => process.env.META_APP_ID ?? "";
  const secret = () => process.env.META_APP_SECRET ?? "";
  const post = <T,>(path: string, data: Record<string, string | undefined>, token: string) =>
    requestJson<T>(o, graph(path), { method: "POST", headers: formHeaders, body: form({ ...data, access_token: token }) }, token);
  const get = <T,>(path: string, token: string) => requestJson<T>(o, graph(`${path}${path.includes("?") ? "&" : "?"}access_token=${encodeURIComponent(token)}`), {}, token);

  return {
    platform,
    label: PLATFORM_LABEL[platform],
    capabilities: CAPABILITIES[platform],
    envVars: ["META_APP_ID", "META_APP_SECRET"],
    isConfigured: () => !!appId() && !!secret(),
    authUrl: ({ state, redirectUri }) =>
      `https://www.facebook.com/${version()}/dialog/oauth?${form({ client_id: appId(), redirect_uri: redirectUri, state, scope: SCOPES[platform], response_type: "code" })}`,

    async connect({ code, redirectUri }) {
      const short = await requestJson<{ access_token?: string }>(
        o, graph(`/oauth/access_token?${form({ client_id: appId(), client_secret: secret(), redirect_uri: redirectUri, code })}`), {}, secret(),
      );
      if (!short.access_token) throw new ProviderError("Meta hat keinen Zugriffstoken geliefert.");
      const long = await requestJson<{ access_token?: string }>(
        o, graph(`/oauth/access_token?${form({ grant_type: "fb_exchange_token", client_id: appId(), client_secret: secret(), fb_exchange_token: short.access_token })}`), {}, secret(),
      );
      const userToken = long.access_token ?? short.access_token;
      const pages = await get<{ data?: Page[] }>("/me/accounts?fields=id,name,access_token,instagram_business_account{id,username}", userToken);
      const list = pages.data ?? [];
      if (platform === "facebook") {
        const page = list[0];
        if (!page) throw new ProviderError("Es wurde keine Facebook-Seite gefunden, die du verwalten darfst.");
        return { tokens: { accessToken: page.access_token }, handle: page.name, externalId: page.id };
      }
      const page = list.find((p) => p.instagram_business_account);
      if (!page?.instagram_business_account) throw new ProviderError("Kein Instagram-Business-Konto gefunden. Verknüpfe es zuerst mit einer Facebook-Seite.");
      return { tokens: { accessToken: page.access_token }, handle: `@${page.instagram_business_account.username ?? page.instagram_business_account.id}`, externalId: page.instagram_business_account.id };
    },

    async publish({ tokens, externalId }, { caption, media }) {
      const token = tokens.accessToken;
      if (platform === "facebook") {
        if (!media) {
          const r = await post<{ id?: string }>(`/${externalId}/feed`, { message: caption }, token);
          if (!r.id) throw new ProviderError("Facebook hat keine Beitrags-ID geliefert.");
          return { externalId: r.id, url: `https://www.facebook.com/${r.id}` };
        }
        const r =
          media.kind === "image"
            ? await post<{ post_id?: string; id?: string }>(`/${externalId}/photos`, { url: media.publicUrl, caption }, token)
            : await post<{ post_id?: string; id?: string }>(`/${externalId}/videos`, { file_url: media.publicUrl, description: caption }, token);
        const id = r.post_id ?? r.id;
        if (!id) throw new ProviderError("Facebook hat keine Beitrags-ID geliefert.");
        return { externalId: id, url: `https://www.facebook.com/${id}` };
      }

      if (!media) throw new ProviderError("Instagram braucht ein Bild oder Video.");
      const container = await post<{ id?: string }>(
        `/${externalId}/media`,
        media.kind === "image" ? { image_url: media.publicUrl, caption } : { media_type: "REELS", video_url: media.publicUrl, caption },
        token,
      );
      if (!container.id) throw new ProviderError("Instagram hat keinen Medien-Container angelegt.");
      await pollUntil(
        o,
        async () => {
          const s = await get<{ status_code?: string }>(`/${container.id}?fields=status_code`, token);
          if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new ProviderError("Instagram konnte das Medium nicht verarbeiten.");
          return s.status_code === "FINISHED" || s.status_code === undefined ? true : null;
        },
        "Instagram",
      );
      const published = await post<{ id?: string }>(`/${externalId}/media_publish`, { creation_id: container.id }, token);
      if (!published.id) throw new ProviderError("Instagram hat nicht veröffentlicht.");
      const link = await get<{ permalink?: string }>(`/${published.id}?fields=permalink`, token).catch(() => ({ permalink: undefined }));
      return { externalId: published.id, url: link.permalink ?? null };
    },

    async remove({ tokens }, externalPostId) {
      if (platform === "instagram") throw new ProviderError("Instagram erlaubt das Löschen über die API nicht. Bitte direkt in der App löschen.");
      await requestJson(o, graph(`/${encodeURIComponent(externalPostId)}?access_token=${encodeURIComponent(tokens.accessToken)}`), { method: "DELETE" }, tokens.accessToken);
    },
  };
}
