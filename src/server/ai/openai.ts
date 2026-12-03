import { defaultHttpOptions, pollUntil, ProviderError, request, requestJson } from "./http";
import type { AiProviderAdapter, HttpOptions } from "./types";

const BASE = "https://api.openai.com/v1";
const model = (name: string, fallback: string) => process.env[name] || fallback;

/** Grobe Schätzungen in Cent pro Auftrag (Preislisten ändern sich; Anbieter-Rechnung ist maßgeblich). */
const EST = { image: 4, video: 40 };
const TEXT_CENTS_PER_M = { input: 15, output: 60 }; // gpt-4o-mini, Näherung

export function openaiAdapter(o: HttpOptions = defaultHttpOptions()): AiProviderAdapter {
  const auth = (key: string) => ({ Authorization: `Bearer ${key}` });
  const json = (key: string) => ({ ...auth(key), "Content-Type": "application/json" });
  return {
    id: "openai",
    label: "OpenAI",
    models: { text: model("OPENAI_TEXT_MODEL", "gpt-4o-mini"), image: model("OPENAI_IMAGE_MODEL", "gpt-image-1"), video: model("OPENAI_VIDEO_MODEL", "sora-2") },
    estimateCents: (kind) => EST[kind],

    async testKey(key) {
      try {
        await request(o, `${BASE}/models`, { headers: auth(key) }, key);
        return { ok: true, message: "Key funktioniert." };
      } catch (e) {
        return { ok: false, message: e instanceof Error ? e.message : "Test fehlgeschlagen." };
      }
    },

    async generateText(key, req) {
      const body = {
        model: model("OPENAI_TEXT_MODEL", "gpt-4o-mini"),
        messages: [
          { role: "system", content: req.system },
          { role: "user", content: req.user },
        ],
        ...(req.json ? { response_format: { type: "json_object" } } : {}),
      };
      const res = await requestJson<{ choices?: { message?: { content?: string } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } }>(
        o, `${BASE}/chat/completions`, { method: "POST", headers: json(key), body: JSON.stringify(body) }, key,
      );
      const text = res.choices?.[0]?.message?.content;
      if (!text) throw new ProviderError("Leere Antwort des Anbieters.");
      const cents = ((res.usage?.prompt_tokens ?? 0) * TEXT_CENTS_PER_M.input + (res.usage?.completion_tokens ?? 0) * TEXT_CENTS_PER_M.output) / 1_000_000;
      return { text, costCents: Math.max(1, Math.ceil(cents)) };
    },

    async generateImage(key, prompt) {
      const res = await requestJson<{ data?: { b64_json?: string }[] }>(
        o, `${BASE}/images/generations`,
        { method: "POST", headers: json(key), body: JSON.stringify({ model: model("OPENAI_IMAGE_MODEL", "gpt-image-1"), prompt, size: "1024x1024", n: 1 }) },
        key,
      );
      const b64 = res.data?.[0]?.b64_json;
      if (!b64) throw new ProviderError("Der Anbieter hat kein Bild geliefert.");
      return { files: [{ kind: "image", mime: "image/png", data: Buffer.from(b64, "base64") }], costCents: EST.image };
    },

    async generateVideo(key, prompt) {
      const created = await requestJson<{ id?: string }>(
        o, `${BASE}/videos`,
        { method: "POST", headers: json(key), body: JSON.stringify({ model: model("OPENAI_VIDEO_MODEL", "sora-2"), prompt, seconds: "4", size: "720x1280" }) },
        key,
      );
      if (!created.id) throw new ProviderError("Der Anbieter hat keinen Video-Auftrag angelegt.");
      await pollUntil(
        o,
        async () => {
          const s = await requestJson<{ status?: string; error?: { message?: string } }>(o, `${BASE}/videos/${encodeURIComponent(created.id!)}`, { headers: auth(key) }, key);
          if (s.status === "failed") throw new ProviderError(`Video-Erzeugung fehlgeschlagen${s.error?.message ? `: ${s.error.message.slice(0, 160)}` : "."}`);
          return s.status === "completed" ? true : null;
        },
        "das Video",
      );
      const res = await request(o, `${BASE}/videos/${encodeURIComponent(created.id)}/content`, { headers: auth(key) }, key);
      const data = Buffer.from(await res.arrayBuffer());
      if (data.length > o.maxDownloadBytes) throw new ProviderError("Die erzeugte Datei ist zu groß.");
      return { files: [{ kind: "video", mime: "video/mp4", data }], costCents: EST.video };
    },
  };
}
