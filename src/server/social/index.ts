import type { SocialPlatform } from "@/lib/types";
import type { HttpOptions } from "../ai/types";
import { metaAdapter } from "./meta";
import { sandboxSocialAdapter } from "./sandbox";
import { tiktokAdapter } from "./tiktok";
import type { SocialAdapter } from "./types";
import { xAdapter } from "./x";
import { youtubeAdapter } from "./youtube";

export { PLATFORMS } from "./rules";

export function getSocialAdapter(platform: SocialPlatform, http?: HttpOptions): SocialAdapter {
  switch (platform) {
    case "instagram":
    case "facebook":
      return metaAdapter(platform, http);
    case "tiktok":
      return tiktokAdapter(http);
    case "youtube":
      return youtubeAdapter(http);
    case "x":
      return xAdapter(http);
  }
}

export { sandboxSocialAdapter };
export const isSocialPlatform = (v: unknown): v is SocialPlatform => v === "instagram" || v === "facebook" || v === "tiktok" || v === "youtube" || v === "x";
