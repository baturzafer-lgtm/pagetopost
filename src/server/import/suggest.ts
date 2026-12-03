import type { ContentSuggestion, StyleCriteria } from "@/lib/types";
import type { ExtractedPage } from "./extract";

export type DraftSuggestion = Pick<ContentSuggestion, "kind" | "title" | "body">;

export interface SuggestionResult {
  suggestions: DraftSuggestion[];
  origin: ContentSuggestion["origin"];
}

export interface GenerateOptions {
  /**
   * Reserviert für Phase "BYO-KI": Mit hinterlegtem Kunden-Key soll ein LLM die Vorschläge erzeugen.
   * Bis dahin (und bei fehlendem Key) greift der regelbasierte Fallback.
   */
  aiKey?: { provider: "openai"; key: string } | null;
}

export async function generateSuggestions(page: ExtractedPage, url: string, style: StyleCriteria, options: GenerateOptions = {}): Promise<SuggestionResult> {
  void options.aiKey; // LLM-Anbindung folgt; derzeit immer Regeln.
  return { suggestions: generateRuleBased(page, url, style), origin: "rules" };
}

const STOPWORDS = new Set(
  `aber alle allem allen aller alles also andere anderen auch dass dein deine deinen deiner dieser diese diesem diesen dieses durch eine einem einen einer eines euch euer eure eurem für gegen haben hatte heute ihnen ihre ihrem ihren ihrer immer jetzt kann können machen mehr nach nicht noch oder schon sein seine seinen seiner sich sind sowie über unser unsere unseren unserer unter viel viele vom von wann warum was weil wenn werden wie wieder wir wird wurde zum zur zwischen
  about after also because been before being from have into just more most only other over some such than that their them then there these they this those through very were what when where which while with would your will can our us the and for are not you all any each both`
    .split(/\s+/),
);
const GENERIC_HEADINGS = /^(kontakt|impressum|datenschutz|menü|menu|navigation|startseite|home|über uns|about|willkommen|login|anmelden|warenkorb|suche)$/i;

const PEOPLE_HINTS: [RegExp, string][] = [
  [/\b(team|mitarbeiter|belegschaft)\b/i, "Das Team bei der Arbeit, nahbar und ungestellt"],
  [/\b(gäste|gast)\b/i, "Gäste im Moment des Genießens, natürlich und unposed"],
  [/\b(kund(en|innen)|klient)/i, "Kundinnen und Kunden im Gespräch oder beim Ausprobieren"],
  [/\b(patient|behandlung)/i, "Behandlung und Beratung mit respektvoller Distanz, keine Gesichter in Großaufnahme"],
  [/\b(kinder|familie)/i, "Familien und Kinder in entspannter Atmosphäre"],
];
const ROOM_HINTS: [RegExp, string][] = [
  [/\bterrasse\b/i, "Terrasse"], [/\bgarten\b/i, "Garten"], [/\b(küche|kochen)\b/i, "Küche"], [/\b(werkstatt|atelier)\b/i, "Werkstatt/Atelier"],
  [/\b(praxis|ordination)\b/i, "Praxisräume"], [/\b(showroom|ausstellung)\b/i, "Showroom"], [/\b(salon|studio)\b/i, "Studio/Salon"],
  [/\b(gastraum|restaurant|café|cafe)\b/i, "Gastraum"], [/\b(zimmer|hotel|unterkunft)\b/i, "Zimmer"], [/\b(laden|shop|geschäft)\b/i, "Verkaufsraum"],
];

export interface ResolvedStyle {
  tonality: "formal" | "casual" | "neutral";
  tonalityLabel: string;
  people: string;
  rooms: string;
}

function inferTonality(text: string): ResolvedStyle["tonality"] {
  const formal = (text.match(/\b(Sie|Ihre[mnrs]?|Ihr)\b/g) ?? []).length;
  const casual = (text.match(/\b(du|dich|dir|dein\w*|ihr|euch|euer\w*)\b/gi) ?? []).length;
  if (formal > casual && formal >= 2) return "formal";
  if (casual > formal) return "casual";
  return "neutral";
}

function labelFromText(value: string): ResolvedStyle["tonality"] | null {
  if (/\b(sie|förmlich|formell|professionell|seriös|sachlich)\b/i.test(value)) return "formal";
  if (/\b(du|locker|herzlich|persönlich|humorvoll|freundlich|jung)\b/i.test(value)) return "casual";
  return null;
}

export function resolveStyle(page: ExtractedPage, style: StyleCriteria): ResolvedStyle {
  const corpus = `${page.title} ${page.description} ${page.headings.join(" ")} ${page.text}`;
  const manual = style.mode === "manual";
  const tonality = (manual && labelFromText(style.tonality)) || inferTonality(corpus);
  const defaultLabel = { formal: "professionell, höflich (Sie)", casual: "herzlich, locker (du)", neutral: "freundlich, klar" }[tonality];
  const people = (manual && style.people.trim()) || PEOPLE_HINTS.find(([re]) => re.test(corpus))?.[1] || "Menschen aus deinem Alltag, natürlich und ungestellt";
  const roomHits = ROOM_HINTS.filter(([re]) => re.test(corpus)).map(([, label]) => label).slice(0, 3);
  const rooms = (manual && style.rooms.trim()) || (roomHits.length ? `${roomHits.join(", ")} bei gutem Licht` : "Charakteristische Räume und Details deines Standorts");
  return { tonality, tonalityLabel: (manual && style.tonality.trim()) || defaultLabel, people, rooms };
}

export function topKeywords(page: ExtractedPage, limit = 4): string[] {
  const counts = new Map<string, number>();
  const weighted: [string, number][] = [[page.title, 3], [page.headings.join(" "), 2], [page.description, 2], [page.text, 1]];
  for (const [src, weight] of weighted) {
    for (const word of src.toLowerCase().match(/[a-zäöüß]{5,}/g) ?? []) {
      if (!STOPWORDS.has(word)) counts.set(word, (counts.get(word) ?? 0) + weight);
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit).map(([w]) => w);
}

function brandName(page: ExtractedPage): string {
  return (page.siteName || page.title.split(/\s+[–—|·-]\s+/)[0] || page.title).trim().slice(0, 60);
}

function sentenceAfter(text: string, heading: string): string | null {
  const i = text.indexOf(heading);
  if (i < 0) return null;
  const rest = text.slice(i + heading.length).trim();
  const m = rest.match(/^(.{20,220}?[.!?])(\s|$)/);
  return m ? m[1] : null;
}

const hashtags = (words: string[]) => words.map((w) => `#${w.replace(/[^a-zäöüß]/g, "")}`).join(" ");

export function generateRuleBased(page: ExtractedPage, url: string, style: StyleCriteria): DraftSuggestion[] {
  const s = resolveStyle(page, style);
  const brand = brandName(page);
  const host = new URL(url).hostname.replace(/^www\./, "");
  const tags = hashtags(topKeywords(page));
  const desc = page.description || page.text.slice(0, 160).replace(/\s\S*$/, "…");
  const out: DraftSuggestion[] = [];

  const hello = { formal: `Willkommen bei ${brand}.`, casual: `Hey, schön, dass du da bist! Das ist ${brand}.`, neutral: `Das ist ${brand}.` }[s.tonality];
  const cta = { formal: `Mehr erfahren Sie auf ${host}.`, casual: `Schau vorbei auf ${host}!`, neutral: `Mehr auf ${host}.` }[s.tonality];

  out.push({ kind: "text", title: `Vorstellung: ${brand}`, body: [hello, desc, cta, tags].filter(Boolean).join(" ") });

  const usable = page.headings.filter((h) => !GENERIC_HEADINGS.test(h) && h.toLowerCase() !== brand.toLowerCase() && !page.title.startsWith(h)).slice(0, 3);
  for (const h of usable) {
    const detail = sentenceAfter(page.text, h);
    const lead = { formal: `Im Fokus: ${h}.`, casual: `Heute dreht sich alles um: ${h}!`, neutral: `Im Fokus: ${h}.` }[s.tonality];
    out.push({ kind: "text", title: `Im Fokus: ${h}`, body: [lead, detail, cta, tags].filter(Boolean).join(" ") });
  }

  out.push({
    kind: "text",
    title: "Blick hinter die Kulissen",
    body: {
      formal: `Ein Blick hinter die Kulissen von ${brand}: Wer steht hinter unserem Angebot? Lernen Sie uns kennen. ${tags}`,
      casual: `Wer steckt eigentlich hinter ${brand}? Wir zeigen dir, wie bei uns gearbeitet wird! ${tags}`,
      neutral: `Ein Blick hinter die Kulissen von ${brand}: So arbeiten wir. ${tags}`,
    }[s.tonality],
  });

  out.push({
    kind: "text",
    title: "Aufruf zum Handeln",
    body: {
      formal: `Haben Sie Fragen oder möchten Sie uns besuchen? Wir freuen uns auf Ihre Nachricht. ${cta}`,
      casual: `Du hast Fragen oder willst vorbeikommen? Schreib uns einfach! ${cta}`,
      neutral: `Fragen oder Interesse? Kontaktieren Sie uns. ${cta}`,
    }[s.tonality],
  });

  const focus = usable[0] ?? brand;
  out.push({ kind: "image", title: `Bildidee: ${focus}`, body: `Motiv: ${focus}. Menschen: ${s.people}. Ort: ${s.rooms}. Tonalität: ${s.tonalityLabel}. Format 4:5, natürliches Licht.` });
  out.push({ kind: "image", title: "Bildidee: Der Ort", body: `Weitwinkel-Aufnahme: ${s.rooms}. Dezenter Hinweis auf ${brand} (Logo oder Beschriftung im Bild). Format 1:1.` });
  if (page.images.length) {
    out.push({ kind: "image", title: "Vorhandenes Seitenbild veredeln", body: `Nutze das Bild von deiner Seite als Basis (Zuschnitt 4:5, Farbkorrektur, Textzeile „${brand}“): ${page.images[0]}` });
  }

  out.push({ kind: "video", title: `Reel (15 s): ${focus}`, body: `Szene 1 (0–5 s): Totale, ${s.rooms}. Szene 2 (5–12 s): Nahaufnahme zu „${focus}“ mit ${s.people.toLowerCase()}. Szene 3 (12–15 s): Logo und ${host}. Ton: dezente Musik plus Originalgeräusche vom Ort; Sprecherstimme ${s.tonalityLabel}.` });
  out.push({ kind: "video", title: "Kurzclip (10 s): Zahlen & Fakten", body: `Drei Einblendungen mit je einer Aussage aus deiner Seite („${(page.headings[1] ?? page.headings[0] ?? desc).slice(0, 60)}“). Ton: kurzer Jingle, ruhiger Beat. Untertitel einblenden.` });

  return out;
}
