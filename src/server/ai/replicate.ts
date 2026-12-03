import { defaultHttpOptions, download, pollUntil, ProviderError, request, requestJson } from "./http";
import type { AiProviderAdapter, GenerationResult, HttpOptions, MediaKind } from "./types";

const BASE = "https://api.replicate.com/v1";
const model = (name: string, fallback: string) => process.env[name] || fallback;
const EST = { image: 1, video: 120 };
const HOSTS = ["replicate.delivery", "replicate.com"];
const MODEL_RE = /^[\w.-]+\/[\w.-]+$/;

export function replicateAdapter(o: HttpOptions = defaultHttpOptions()): AiProviderAdapter {
  const headers = (key: string) => ({ Authorization: `Bearer ${key}`, "Content-Type": "application/json" });

  async function run(key: string, kind: MediaKind, prompt: string): Promise<GenerationResult> {
    const slug = kind === "image" ? model("REPLICATE_IMAGE_MODEL", "black-forest-labs/flux-schnell") : model("REPLICATE_VIDEO_MODEL", "google/veo-3-fast");
    if (!MODEL_RE.test(slug)) throw new ProviderError("Ungültiger Replicate-Modellname in der Konfiguration.");
    const created = await requestJson<{ id?: string }>(
      o, `${BASE}/models/${slug}/predictions`,
      { method: "POST", headers: headers(key), body: JSON.stringify({ input: { prompt } }) },
      key,
    );
    if (!created.id || !/^[\w-]+$/.test(created.id)) throw new ProviderError("Der Anbieter hat keinen Auftrag angelegt.");
    const output = await pollUntil(
      o,
      async () => {
        const s = await requestJson<{ status?: string; output?: unknown; error?: string }>(o, `${BASE}/predictions/${created.id}`, { headers: headers(key) }, key);
        if (s.status === "failed" || s.status === "canceled") throw new ProviderError(`Erzeugung fehlgeschlagen${s.error ? `: ${String(s.error).slice(0, 160)}` : "."}`);
        return s.status === "succeeded" ? (s.output ?? "") : null;
      },
      kind === "image" ? "das Bild" : "das Video",
    );
    const url = Array.isArray(output) ? output[0] : output;
    if (typeof url !== "string" || !url) throw new ProviderError("Der Anbieter hat keine Datei geliefert.");
    const file = await download(o, url, HOSTS, key);
    const fallbackMime = kind === "image" ? "image/webp" : "video/mp4";
    const mime = file.mime.startsWith(`${kind}/`) ? file.mime : fallbackMime;
    return { files: [{ kind, mime, data: file.data }], costCents: EST[kind] };
  }

  return {
    id: "replicate",
    label: "Replicate",
    models: { image: model("REPLICATE_IMAGE_MODEL", "black-forest-labs/flux-schnell"), video: model("REPLICATE_VIDEO_MODEL", "google/veo-3-fast") },
    estimateCents: (kind) => EST[kind],
    async testKey(key) {
      try {
        await request(o, `${BASE}/account`, { headers: headers(key) }, key);
        return { ok: true, message: "Key funktioniert." };
      } catch (e) {
        return { ok: false, message: e instanceof Error ? e.message : "Test fehlgeschlagen." };
      }
    },
    generateImage: (key, prompt) => run(key, "image", prompt),
    generateVideo: (key, prompt) => run(key, "video", prompt),
  };
}
