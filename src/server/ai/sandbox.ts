import type { AiProviderAdapter, GeneratedFile } from "./types";

/**
 * Sandbox-Provider ohne echten Key: erzeugt klar gekennzeichnete Platzhalter (SVG, animiertes SVG + WAV-Ton)
 * und simulierte Kosten, damit Job-Flow und Budget-Logik ohne KI-Anbieter testbar sind.
 */
export const SANDBOX_COSTS = { image: 3, video: 25 } as const;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function wrap(text: string, max = 28, lines = 4): string[] {
  const out: string[] = [];
  let cur = "";
  for (const w of text.split(/\s+/).filter(Boolean)) {
    if ((cur + " " + w).trim().length > max) {
      out.push(cur);
      cur = w.slice(0, max);
    } else cur = (cur + " " + w).trim();
    if (out.length === lines) break;
  }
  if (cur && out.length < lines) out.push(cur);
  return out.slice(0, lines);
}

function svg(prompt: string, animated: boolean): string {
  const text = wrap(prompt)
    .map((l, i) => `<text x="540" y="${520 + i * 56}" text-anchor="middle" font-size="40" fill="#0f172a">${esc(l)}</text>`)
    .join("");
  const anim = animated
    ? `<circle cx="540" cy="250" r="60" fill="#22c55e"><animate attributeName="r" values="60;110;60" dur="2s" repeatCount="indefinite"/><animate attributeName="cx" values="240;840;240" dur="3s" repeatCount="indefinite"/></circle>`
    : `<circle cx="540" cy="250" r="80" fill="#22c55e"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1080" font-family="system-ui,sans-serif"><rect width="1080" height="1080" fill="#ecfdf5"/><rect x="24" y="24" width="1032" height="1032" rx="40" fill="none" stroke="#16a34a" stroke-width="6" stroke-dasharray="24 16"/>${anim}<text x="540" y="400" text-anchor="middle" font-size="56" font-weight="700" fill="#15803d">SANDBOX · ${animated ? "Beispiel-Video" : "Beispielbild"}</text>${text}<text x="540" y="1000" text-anchor="middle" font-size="30" fill="#475569">Kein echter KI-Output – hinterlege einen KI-Key für echte Medien.</text></svg>`;
}

/** Kurzer, sanfter Ton (C-Dur-Arpeggio) als 16-Bit-Mono-WAV. */
export function sandboxWav(seconds = 3, rate = 22050): Buffer {
  const n = Math.floor(seconds * rate);
  const data = Buffer.alloc(n * 2);
  const notes = [261.63, 329.63, 392.0, 523.25];
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const f = notes[Math.floor((t / seconds) * notes.length)];
    const env = Math.min(1, t * 20, (seconds - t) * 8) * 0.35;
    data.writeInt16LE(Math.round(Math.sin(2 * Math.PI * f * t) * env * 32767), i * 2);
  }
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write("WAVEfmt ", 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

export function sandboxAdapter(delayMs = Number(process.env.SANDBOX_DELAY_MS ?? 2500)): AiProviderAdapter {
  const wait = () => new Promise((r) => setTimeout(r, delayMs));
  return {
    id: "sandbox",
    label: "Sandbox (Mock, kein Key nötig)",
    models: { image: "Platzhalter-SVG", video: "Animiertes SVG + Ton" },
    estimateCents: (kind) => SANDBOX_COSTS[kind],
    async testKey() {
      return { ok: true, message: "Sandbox braucht keinen Key." };
    },
    async generateImage(_key, prompt) {
      await wait();
      return { files: [{ kind: "image", mime: "image/svg+xml", data: Buffer.from(svg(prompt, false)) }], costCents: SANDBOX_COSTS.image };
    },
    async generateVideo(_key, prompt) {
      await wait();
      const files: GeneratedFile[] = [
        { kind: "video", mime: "image/svg+xml", data: Buffer.from(svg(prompt, true)) },
        { kind: "audio", mime: "audio/wav", data: sandboxWav() },
      ];
      return { files, costCents: SANDBOX_COSTS.video };
    },
  };
}
