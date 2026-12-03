import { describe, expect, it } from "vitest";
import { extractPage } from "./extract";
import { generateRuleBased, generateSuggestions, resolveStyle, topKeywords } from "./suggest";

const html = `<html lang="de"><head><title>Café Sonnenschein – Frühstück</title>
<meta name="description" content="Das gemütliche Café mit Terrasse. Bei uns sind Gäste willkommen, du findest uns mitten in Graz."><meta property="og:image" content="/hero.jpg"></head>
<body><main><h1>Café Sonnenschein</h1><h2>Frühstück am Wochenende</h2><p>Unser Brunch mit regionalen Zutaten startet jeden Sonntag um neun Uhr. Komm vorbei und bring deine Freunde mit.</p>
<h2>Kontakt</h2><h2>Kuchen aus eigener Backstube</h2><p>Frischer Kuchen aus unserer Backstube, Kuchen jeden Tag.</p></main></body></html>`;
const page = extractPage(html, "https://sonnenschein.example/");
const auto = { mode: "auto", tonality: "", people: "", rooms: "" } as const;

describe("Regelbasierte Vorschläge", () => {
  it("erzeugt Text-, Bild- und Videoideen", () => {
    const s = generateRuleBased(page, "https://sonnenschein.example/", auto);
    const kinds = new Set(s.map((x) => x.kind));
    expect(kinds).toEqual(new Set(["text", "image", "video"]));
    expect(s.length).toBeGreaterThanOrEqual(8);
    expect(new Set(s.map((x) => x.title)).size).toBe(s.length);
  });
  it("überspringt generische Überschriften und nutzt Folgesatz", () => {
    const s = generateRuleBased(page, "https://sonnenschein.example/", auto);
    expect(s.some((x) => x.title.includes("Kontakt"))).toBe(false);
    expect(s.find((x) => x.title === "Im Fokus: Frühstück am Wochenende")?.body).toContain("Unser Brunch");
  });
  it("Auto-Modus erkennt Du-Ansprache, Räume und Personen", () => {
    const r = resolveStyle(page, auto);
    expect(r.tonality).toBe("casual");
    expect(r.rooms).toMatch(/Terrasse/);
    expect(r.people).toMatch(/Gäste/);
  });
  it("manuelle Stil-Kriterien haben Vorrang", () => {
    const r = resolveStyle(page, { mode: "manual", tonality: "professionell, per Sie", people: "Nur Hände, keine Gesichter", rooms: "Backstube" });
    expect(r).toMatchObject({ tonality: "formal", people: "Nur Hände, keine Gesichter", rooms: "Backstube" });
    const s = generateRuleBased(page, "https://sonnenschein.example/", { mode: "manual", tonality: "per Sie", people: "Nur Hände", rooms: "Backstube" });
    expect(s[0].body).toContain("Mehr erfahren Sie");
    expect(s.find((x) => x.kind === "image")?.body).toContain("Backstube");
  });
  it("Keywords ohne Stoppwörter", () => {
    expect(topKeywords(page)).toContain("kuchen");
  });
  it("ohne KI-Key: origin = rules", async () => {
    const res = await generateSuggestions(page, "https://sonnenschein.example/", auto, { aiKey: null });
    expect(res.origin).toBe("rules");
  });
});
