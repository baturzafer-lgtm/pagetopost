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

/** Interpretiert den Wert eines `datetime-local`-Feldes als Wiener Ortszeit. */
export function parseViennaLocal(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  const wall = Date.UTC(y, mo - 1, d, h, mi);
  const fmt = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Vienna", hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" });
  const offset = (t: number) => {
    const parts = fmt.formatToParts(new Date(t));
    const g = (type: string) => Number(parts.find((p) => p.type === type)!.value);
    return Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute")) - t;
  };
  const first = wall - offset(wall);
  const date = new Date(wall - offset(first));
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Ohne eigenen Namen heißt das Unternehmen wie die Website-Adresse, z. B. „cafe-sonnenschein.at“. */
export function nameFromUrl(url: string): string {
  const host = url.replace(/^[a-z]+:\/\//i, "").split(/[/?#]/)[0].replace(/^www\./i, "").replace(/:\d+$/, "");
  return host.length >= 2 ? host.slice(0, 80) : "Mein Unternehmen";
}
