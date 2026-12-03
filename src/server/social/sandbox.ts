import type { SocialPlatform } from "@/lib/types";
import { CAPABILITIES, PLATFORM_LABEL } from "./rules";
import type { SocialAdapter } from "./types";

/** Mock-Kanal: verbindet ohne Developer-App und „veröffentlicht“ nur zum Schein. Nichts verlässt den Server. */
export function sandboxSocialAdapter(platform: SocialPlatform): SocialAdapter {
  return {
    platform,
    label: `${PLATFORM_LABEL[platform]} (Mock)`,
    capabilities: CAPABILITIES[platform],
    envVars: [],
    isConfigured: () => true,
    authUrl: () => {
      throw new Error("Der Mock-Kanal nutzt kein OAuth.");
    },
    async connect() {
      return { tokens: { accessToken: "sandbox" }, handle: `mock-${platform}`, externalId: `mock_${platform}` };
    },
    async publish() {
      return { externalId: `mock_${crypto.randomUUID()}`, url: null };
    },
    async remove() {},
  };
}
