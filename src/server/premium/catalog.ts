import type { PremiumServiceInfo } from "./logic";

export const PREMIUM_MODEL = "Mock-Modell (Platzhalter, keine echte KI)";

interface Def { id: string; env: string; kind: "image" | "video"; label: string; scope: string; quality: string; defaultCents: number; maxQuantity: number }

/** Platzhalter-Preise je Einheit in Cent; per Env `PREMIUM_PRICE_<ID>_CENTS` überschreibbar. Bewusst deutlich über den Eigen-Key-Kosten. */
const DEFS: Def[] = [
  { id: "image_standard", env: "IMAGE_STANDARD", kind: "image", label: "Bild Standard", scope: "1 Bild, 1024 × 1024", quality: "Standardqualität", defaultCents: 150, maxQuantity: 4 },
  { id: "image_hd", env: "IMAGE_HD", kind: "image", label: "Bild HD", scope: "1 Bild, 2048 × 2048", quality: "Hohe Qualität", defaultCents: 300, maxQuantity: 4 },
  { id: "video_short", env: "VIDEO_SHORT", kind: "video", label: "Kurzvideo 8 s mit Ton", scope: "1 Video, 8 Sekunden, mit Ton", quality: "Standardqualität", defaultCents: 1200, maxQuantity: 1 },
  { id: "video_long", env: "VIDEO_LONG", kind: "video", label: "Video 15 s mit Ton", scope: "1 Video, 15 Sekunden, mit Ton", quality: "Hohe Qualität", defaultCents: 2200, maxQuantity: 1 },
];

export const premiumEnabled = () => process.env.PREMIUM_ENABLED !== "false";

export function getPremiumServices(): PremiumServiceInfo[] {
  return DEFS.map((d) => {
    const raw = Number(process.env[`PREMIUM_PRICE_${d.env}_CENTS`]);
    return { id: d.id, kind: d.kind, label: d.label, scope: d.scope, quality: d.quality, model: PREMIUM_MODEL, unitCents: Number.isInteger(raw) && raw > 0 ? raw : d.defaultCents, maxQuantity: d.maxQuantity };
  });
}

export const getPremiumService = (id: string) => getPremiumServices().find((s) => s.id === id);
