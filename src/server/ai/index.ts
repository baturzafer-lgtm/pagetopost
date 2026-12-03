import type { AiProviderId, OwnGenerationProviderId } from "@/lib/types";
import { geminiAdapter } from "./gemini";
import { openaiAdapter } from "./openai";
import { replicateAdapter } from "./replicate";
import { sandboxAdapter } from "./sandbox";
import type { AiProviderAdapter, HttpOptions } from "./types";

export const AI_PROVIDER_IDS: AiProviderId[] = ["openai", "gemini", "replicate"];

export function isAiProviderId(v: unknown): v is AiProviderId {
  return typeof v === "string" && (AI_PROVIDER_IDS as string[]).includes(v);
}

export function getAdapter(id: OwnGenerationProviderId, http?: HttpOptions): AiProviderAdapter {
  switch (id) {
    case "openai":
      return openaiAdapter(http);
    case "gemini":
      return geminiAdapter(http);
    case "replicate":
      return replicateAdapter(http);
    case "sandbox":
      return sandboxAdapter();
  }
}

export type { AiProviderAdapter } from "./types";
