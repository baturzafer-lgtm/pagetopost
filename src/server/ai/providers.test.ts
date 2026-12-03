import { describe, expect, it, vi } from "vitest";
import { geminiAdapter } from "./gemini";
import { getAdapter, isAiProviderId } from "./index";
import { openaiAdapter } from "./openai";
import { replicateAdapter } from "./replicate";
import { sandboxAdapter, sandboxWav, SANDBOX_COSTS } from "./sandbox";
import type { HttpOptions } from "./types";

const KEY = "sk-test-SECRETSECRET123456";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function http(handler: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => handler(String(url), init ?? {}));
  const opts: HttpOptions = { fetch: fetchMock as unknown as typeof fetch, pollMs: 1, timeoutMs: 2000, maxDownloadBytes: 1024 * 1024 };
  return { fetchMock, opts };
}

describe("Sandbox", () => {
  it("liefert gekennzeichnetes Bild, Video+Ton und simulierte Kosten", async () => {
    const a = sandboxAdapter(0);
    const img = await a.generateImage!("", "Eis <script>alert(1)</script> im Café");
    expect(img.costCents).toBe(SANDBOX_COSTS.image);
    const svg = img.files[0].data.toString();
    expect(svg).toContain("SANDBOX");
    expect(svg).not.toContain("<script>");
    const vid = await a.generateVideo!("", "Kaffee");
    expect(vid.files.map((f) => f.kind)).toEqual(["video", "audio"]);
    expect(vid.costCents).toBe(SANDBOX_COSTS.video);
    expect(sandboxWav(1).subarray(0, 4).toString()).toBe("RIFF");
  });
});

describe("OpenAI-Adapter", () => {
  it("testKey: ok und abgelehnt, ohne den Key in der Meldung", async () => {
    const ok = http(() => json({ data: [] }));
    expect(await openaiAdapter(ok.opts).testKey(KEY)).toMatchObject({ ok: true });
    expect((ok.fetchMock.mock.calls[0][1]!.headers as Record<string, string>).Authorization).toBe(`Bearer ${KEY}`);
    const bad = http(() => json({ error: { message: `Incorrect API key provided: ${KEY}` } }, 401));
    const r = await openaiAdapter(bad.opts).testKey(KEY);
    expect(r.ok).toBe(false);
    expect(r.message).not.toContain("SECRET");
  });

  it("Bild: dekodiert b64 und liefert Kosten", async () => {
    const { opts } = http(() => json({ data: [{ b64_json: Buffer.from("PNG").toString("base64") }] }));
    const r = await openaiAdapter(opts).generateImage!(KEY, "Eis");
    expect(r.files[0]).toMatchObject({ kind: "image", mime: "image/png" });
    expect(r.files[0].data.toString()).toBe("PNG");
    expect(r.costCents).toBeGreaterThan(0);
  });

  it("Video: erstellt Auftrag, pollt bis fertig, lädt Inhalt", async () => {
    let polls = 0;
    const { opts } = http((url, init) => {
      if (init.method === "POST") return json({ id: "video_1" });
      if (url.endsWith("/content")) return new Response(Buffer.from("MP4"), { headers: { "content-type": "video/mp4" } });
      return json({ status: ++polls < 2 ? "in_progress" : "completed" });
    });
    const r = await openaiAdapter(opts).generateVideo!(KEY, "Kaffee");
    expect(polls).toBe(2);
    expect(r.files[0]).toMatchObject({ kind: "video", mime: "video/mp4" });
  });

  it("Video: fehlgeschlagener Auftrag wird gemeldet; Text liefert Kosten aus Token-Nutzung", async () => {
    const failing = http((_u, init) => (init.method === "POST" ? json({ id: "v" }) : json({ status: "failed", error: { message: "blockiert" } })));
    await expect(openaiAdapter(failing.opts).generateVideo!(KEY, "x")).rejects.toThrow(/blockiert/);
    const text = http(() => json({ choices: [{ message: { content: "{}" } }], usage: { prompt_tokens: 2000, completion_tokens: 1000 } }));
    const r = await openaiAdapter(text.opts).generateText!(KEY, { system: "s", user: "u", json: true });
    expect(r).toEqual({ text: "{}", costCents: 1 });
  });
});

describe("Gemini-Adapter", () => {
  it("Video: Long-Running-Operation und Download nur von Google-Hosts", async () => {
    const make = (uri: string) =>
      http((url, init) => {
        if (init.method === "POST") return json({ name: "models/veo/operations/abc" });
        if (url.includes("/operations/")) return json({ done: true, response: { generateVideoResponse: { generatedSamples: [{ video: { uri } }] } } });
        return new Response(Buffer.from("MP4"), { headers: { "content-type": "video/mp4" } });
      });
    const good = make("https://generativelanguage.googleapis.com/v1beta/files/x:download?alt=media");
    const r = await geminiAdapter(good.opts).generateVideo!(KEY, "Kaffee");
    expect(r.files[0].kind).toBe("video");
    const evil = make("https://evil.example.com/x.mp4");
    await expect(geminiAdapter(evil.opts).generateVideo!(KEY, "Kaffee")).rejects.toThrow(/abgelehnt/);
    const internal = make("http://169.254.169.254/latest");
    await expect(geminiAdapter(internal.opts).generateVideo!(KEY, "Kaffee")).rejects.toThrow(/abgelehnt/);
  });

  it("Bild: Imagen-Antwort", async () => {
    const { opts } = http(() => json({ predictions: [{ bytesBase64Encoded: Buffer.from("IMG").toString("base64"), mimeType: "image/png" }] }));
    expect((await geminiAdapter(opts).generateImage!(KEY, "Eis")).files[0].data.toString()).toBe("IMG");
  });
});

describe("Replicate-Adapter", () => {
  it("Bild: Prediction pollen und von replicate.delivery laden", async () => {
    const { opts } = http((url, init) => {
      if (init.method === "POST") return json({ id: "p1" });
      if (url.includes("/predictions/")) return json({ status: "succeeded", output: ["https://replicate.delivery/x/out.webp"] });
      return new Response(Buffer.from("WEBP"), { headers: { "content-type": "image/webp" } });
    });
    const r = await replicateAdapter(opts).generateImage!(KEY, "Eis");
    expect(r.files[0]).toMatchObject({ kind: "image", mime: "image/webp" });
  });

  it("lehnt fremde Download-Hosts ab und meldet 429 verständlich", async () => {
    const evil = http((url, init) =>
      init.method === "POST" ? json({ id: "p1" }) : url.includes("/predictions/") ? json({ status: "succeeded", output: "https://evil.test/a.png" }) : json({}),
    );
    await expect(replicateAdapter(evil.opts).generateImage!(KEY, "x")).rejects.toThrow(/abgelehnt/);
    const limited = http(() => json({}, 429));
    await expect(replicateAdapter(limited.opts).generateImage!(KEY, "x")).rejects.toThrow(/Limit|Guthaben/);
  });
});

describe("Registry", () => {
  it("kennt Provider-IDs", () => {
    expect(isAiProviderId("openai")).toBe(true);
    expect(isAiProviderId("sandbox")).toBe(false);
    expect(getAdapter("sandbox").estimateCents("image")).toBe(SANDBOX_COSTS.image);
    for (const id of ["openai", "gemini", "replicate"] as const) expect(getAdapter(id).estimateCents("video")).toBeGreaterThan(0);
  });
});
