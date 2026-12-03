import type { GenerationProviderId } from "@/lib/types";

export type MediaKind = "image" | "video";

export interface GeneratedFile {
  kind: "image" | "video" | "audio";
  mime: string;
  data: Buffer;
}

export interface GenerationResult {
  files: GeneratedFile[];
  /** Kosten in Cent. Anbieter liefern selten exakte Kosten; meist ist das die Preis-Schätzung. */
  costCents: number;
}

export interface TextRequest {
  system: string;
  user: string;
  /** Antwort als JSON-Objekt erzwingen. */
  json?: boolean;
}

export interface TextResult {
  text: string;
  costCents: number;
}

export interface KeyTestResult {
  ok: boolean;
  message: string;
}

/** Adapter-Interface: ein Anbieter pro Datei. Keys werden pro Aufruf übergeben und nie gespeichert. */
export interface AiProviderAdapter {
  id: GenerationProviderId;
  label: string;
  /** Anzeigetext zu den Modellen, z. B. "gpt-image-1 · Sora". */
  models: Partial<Record<MediaKind | "text", string>>;
  testKey(key: string): Promise<KeyTestResult>;
  estimateCents(kind: MediaKind): number;
  generateImage?(key: string, prompt: string): Promise<GenerationResult>;
  /** Kurzes Video, nach Möglichkeit mit Ton. */
  generateVideo?(key: string, prompt: string): Promise<GenerationResult>;
  generateText?(key: string, req: TextRequest): Promise<TextResult>;
}

export interface HttpOptions {
  fetch: typeof fetch;
  pollMs: number;
  timeoutMs: number;
  maxDownloadBytes: number;
}
