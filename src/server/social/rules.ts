import type { SocialPlatform } from "@/lib/types";
import type { SocialCapabilities } from "./types";

export const PLATFORMS: SocialPlatform[] = ["instagram", "facebook", "tiktok", "youtube", "x"];

export const PLATFORM_LABEL: Record<SocialPlatform, string> = { instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok", youtube: "YouTube", x: "X" };

export const CAPABILITIES: Record<SocialPlatform, SocialCapabilities> = {
  instagram: { image: true, video: true, textOnly: false, delete: false, maxCaption: 2200 },
  facebook: { image: true, video: true, textOnly: true, delete: true, maxCaption: 5000 },
  tiktok: { image: false, video: true, textOnly: false, delete: false, maxCaption: 2200 },
  youtube: { image: false, video: true, textOnly: false, delete: true, maxCaption: 5000 },
  x: { image: true, video: false, textOnly: true, delete: true, maxCaption: 280 },
};

const LIVE_IMAGE = ["image/png", "image/jpeg", "image/webp"];

/**
 * Prüft, ob Text und Medium zur Plattform passen. Gibt eine deutsche Fehlermeldung oder null zurück.
 * Mock-Medien (SVG/WAV aus der Sandbox) sind nur auf Mock-Kanälen erlaubt.
 */
export function checkPostFit(platform: SocialPlatform, caption: string, media: { kind: "image" | "video"; mime: string } | null, sandboxAccount: boolean): string | null {
  const cap = CAPABILITIES[platform];
  const name = PLATFORM_LABEL[platform];
  if (!caption.trim() && !media) return "Bitte gib einen Text oder ein Medium an.";
  if (caption.length > cap.maxCaption) return `Der Text ist für ${name} zu lang (max. ${cap.maxCaption} Zeichen).`;
  if (!media && !cap.textOnly) return `${name} braucht ein ${cap.video && !cap.image ? "Video" : "Bild oder Video"}.`;
  if (media) {
    if (media.kind === "image" && !cap.image) return `${name} unterstützt keine Bilder.`;
    if (media.kind === "video" && !cap.video) return `${name} unterstützt in dieser App keine Videos.`;
    if (!sandboxAccount) {
      const ok = media.kind === "video" ? media.mime.startsWith("video/") : LIVE_IMAGE.includes(media.mime);
      if (!ok) return "Dieses Medium stammt aus der Sandbox oder hat ein nicht unterstütztes Format und kann nicht auf einem echten Kanal veröffentlicht werden.";
    }
  }
  return null;
}
