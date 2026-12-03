import * as cheerio from "cheerio";

export interface ExtractedPage {
  title: string;
  siteName: string;
  description: string;
  language: string;
  headings: string[];
  text: string;
  images: string[];
  linksFound: number;
}

const clean = (s: string | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
const MAX_TEXT = 6000;
const IMAGE_SKIP = /sprite|pixel|spacer|1x1|tracking|favicon|emoji|loader|blank\.|placeholder/i;

function absolute(href: string | undefined, base: string): string | null {
  if (!href) return null;
  try {
    const u = new URL(href.trim(), base);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

export function extractPage(html: string, pageUrl: string): ExtractedPage {
  const $ = cheerio.load(html);
  const meta = (sel: string) => clean($(sel).attr("content"));

  const h1 = clean($("h1").first().text());
  const title = meta('meta[property="og:title"]') || clean($("title").first().text()) || h1 || new URL(pageUrl).hostname;
  const description = meta('meta[name="description"]') || meta('meta[property="og:description"]');
  const siteName = meta('meta[property="og:site_name"]');
  const language = clean($("html").attr("lang")).slice(0, 12);

  const images: string[] = [];
  const addImage = (src: string | undefined, width?: string, height?: string) => {
    const abs = absolute(src, pageUrl);
    if (!abs || IMAGE_SKIP.test(abs) || images.includes(abs)) return;
    if ((width && parseInt(width) <= 64) || (height && parseInt(height) <= 64)) return;
    images.push(abs);
  };
  addImage(meta('meta[property="og:image"]'));
  addImage(meta('meta[name="twitter:image"]'));
  $("img").each((_, el) => {
    const $el = $(el);
    addImage($el.attr("src") || $el.attr("data-src") || $el.attr("data-lazy-src"), $el.attr("width"), $el.attr("height"));
  });

  const host = new URL(pageUrl).hostname.replace(/^www\./, "");
  const links = new Set<string>();
  $("a[href]").each((_, el) => {
    const abs = absolute($(el).attr("href"), pageUrl);
    if (!abs) return;
    const u = new URL(abs);
    if (u.hostname.replace(/^www\./, "") !== host) return;
    links.add(u.origin + u.pathname.replace(/\/$/, ""));
  });
  links.delete(new URL(pageUrl).origin + new URL(pageUrl).pathname.replace(/\/$/, ""));

  $("script, style, noscript, svg, iframe, template, nav, footer, form, select, button, [aria-hidden='true']").remove();

  const headings: string[] = [];
  $("h1, h2, h3").each((_, el) => {
    const t = clean($(el).text());
    if (t.length >= 3 && t.length <= 120 && !headings.includes(t)) headings.push(t);
  });

  const root = $("main").first().length ? $("main").first() : $("body");
  const text = clean(root.text()).slice(0, MAX_TEXT);

  return { title: title.slice(0, 200), siteName, description: description.slice(0, 400), language, headings: headings.slice(0, 12), text, images: images.slice(0, 20), linksFound: links.size };
}
