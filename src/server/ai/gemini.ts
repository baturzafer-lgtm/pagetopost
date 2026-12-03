import { defaultHttpOptions, download, pollUntil, ProviderError, request, requestJson } from "./http";
import type { AiProviderAdapter, HttpOptions } from "./types";

const BASE = "https://generativelanguage.googleapis.com/v1beta";
const model = (name: string, fallback: string) => process.env[name] || fallback;
const EST = { image: 4, video: 120 };
const HOSTS = ["googleapis.com", "googleusercontent.com"];

export function geminiAdapter(o: HttpOptions = defaultHttpOptions()): AiProviderAdapter {
  const headers = (key: string) => ({ "x-goog-api-key": key, "Content-Type": "application/json" });
  return {
    id: "gemini",
    label: "Google Gemini (Imagen / Veo)",
    models: { image: model("GEMINI_IMAGE_MODEL", "imagen-4.0-generate-001"), video: model("GEMINI_VIDEO_MODEL", "veo-3.0-fast-generate-001") },
    estimateCents: (kind) => EST[kind],

    async testKey(key) {
      try {
        await request(o, `${BASE}/models?pageSize=1`, { headers: headers(key) }, key);
        return { ok: true, message: "Key funktioniert." };
      } catch (e) {
        return { ok: false, message: e instanceof Error ? e.message : "Test fehlgeschlagen." };
      }
    },

    async generateImage(key, prompt) {
      const res = await requestJson<{ predictions?: { bytesBase64Encoded?: string; mimeType?: string }[] }>(
        o, `${BASE}/models/${model("GEMINI_IMAGE_MODEL", "imagen-4.0-generate-001")}:predict`,
        { method: "POST", headers: headers(key), body: JSON.stringify({ instances: [{ prompt }], parameters: { sampleCount: 1, aspectRatio: "1:1" } }) },
        key,
      );
      const p = res.predictions?.[0];
      if (!p?.bytesBase64Encoded) throw new ProviderError("Der Anbieter hat kein Bild geliefert (evtl. durch Sicherheitsfilter blockiert).");
      return { files: [{ kind: "image", mime: p.mimeType ?? "image/png", data: Buffer.from(p.bytesBase64Encoded, "base64") }], costCents: EST.image };
    },

    async generateVideo(key, prompt) {
      const op = await requestJson<{ name?: string }>(
        o, `${BASE}/models/${model("GEMINI_VIDEO_MODEL", "veo-3.0-fast-generate-001")}:predictLongRunning`,
        { method: "POST", headers: headers(key), body: JSON.stringify({ instances: [{ prompt }] }) },
        key,
      );
      if (!op.name || !/^[\w./-]+$/.test(op.name)) throw new ProviderError("Der Anbieter hat keinen Video-Auftrag angelegt.");
      const uri = await pollUntil(
        o,
        async () => {
          const s = await requestJson<{
            done?: boolean;
            error?: { message?: string };
            response?: { generateVideoResponse?: { generatedSamples?: { video?: { uri?: string } }[]; raiMediaFilteredReasons?: string[] } };
          }>(o, `${BASE}/${op.name}`, { headers: headers(key) }, key);
          if (!s.done) return null;
          if (s.error) throw new ProviderError(`Video-Erzeugung fehlgeschlagen${s.error.message ? `: ${s.error.message.slice(0, 160)}` : "."}`);
          const found = s.response?.generateVideoResponse?.generatedSamples?.[0]?.video?.uri;
          if (!found) throw new ProviderError("Der Anbieter hat kein Video geliefert (evtl. durch Sicherheitsfilter blockiert).");
          return found;
        },
        "das Video",
      );
      const file = await download(o, uri, HOSTS, key, { "x-goog-api-key": key });
      return { files: [{ kind: "video", mime: file.mime.startsWith("video/") ? file.mime : "video/mp4", data: file.data }], costCents: EST.video };
    },
  };
}
