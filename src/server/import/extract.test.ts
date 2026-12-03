import { describe, expect, it } from "vitest";
import { extractPage } from "./extract";

const html = `<!doctype html><html lang="de"><head>
<title>Café Sonnenschein – Frühstück &amp; Kuchen</title>
<meta name="description" content="Das gemütliche Café mit Terrasse im Herzen von Graz.">
<meta property="og:image" content="/img/hero.jpg"><meta property="og:site_name" content="Café Sonnenschein">
<script>var x = "nicht sichtbar";</script><style>.a{}</style></head>
<body><nav><a href="/menu">Menü</a></nav>
<main><h1>Willkommen im Café</h1><p>Frisch gebackener Kuchen jeden Tag.</p><h2>Frühstück</h2><p>Brunch am Wochenende.</p>
<img src="/img/kuchen.jpg" width="800"><img src="/img/pixel.gif"><img src="data:image/png;base64,xx"><img src="/icon.png" width="16">
<a href="/events">Events</a><a href="https://extern.example/x">Extern</a><a href="/events#a">Events</a><a href="mailto:a@b.de">Mail</a></main>
<footer>Impressum</footer></body></html>`;

describe("extractPage", () => {
  const page = extractPage(html, "https://sonnenschein.example/");
  it("liest Titel, Meta und Sprache", () => {
    expect(page.title).toContain("Café Sonnenschein");
    expect(page.description).toMatch(/Terrasse/);
    expect(page.siteName).toBe("Café Sonnenschein");
    expect(page.language).toBe("de");
  });
  it("liefert Text ohne Skripte/Navigation/Footer und Überschriften", () => {
    expect(page.text).toContain("Frisch gebackener Kuchen");
    expect(page.text).not.toMatch(/nicht sichtbar|Impressum|Menü/);
    expect(page.headings).toEqual(["Willkommen im Café", "Frühstück"]);
  });
  it("sammelt absolute Bilder ohne Tracking/Daten-URLs/Mini-Icons", () => {
    expect(page.images).toEqual(["https://sonnenschein.example/img/hero.jpg", "https://sonnenschein.example/img/kuchen.jpg"]);
  });
  it("zählt interne Links einmalig", () => {
    expect(page.linksFound).toBe(2);
  });
});
