const eur = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });

export const formatEuro = (cents: number) => eur.format(cents / 100);

export const formatDate = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("de-DE", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Europe/Vienna",
      })
    : "—";

export const roleLabel = {
  owner: "Inhaber:in",
  admin: "Admin",
  editor: "Redaktion",
  viewer: "Lesezugriff",
} as const;

export const platformLabel = {
  instagram: "Instagram",
  facebook: "Facebook",
  tiktok: "TikTok",
  youtube: "YouTube",
  x: "X",
} as const;

export const postStatusLabel = {
  draft: "Entwurf",
  in_review: "In Freigabe",
  approved: "Freigegeben",
  scheduled: "Geplant",
  posting: "Wird gesendet",
  posted: "Veröffentlicht",
  failed: "Fehlgeschlagen",
  removed: "Gelöscht",
} as const;
