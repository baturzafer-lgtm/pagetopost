import { beforeEach, describe, expect, it, vi } from "vitest";
import { openDb } from "@/db";

let db: ReturnType<typeof openDb>;
vi.mock("@/db", async (orig) => {
  const mod = await orig<typeof import("@/db")>();
  return { ...mod, getDb: () => db };
});

const generateText = vi.fn();
vi.mock("./ai", async (orig) => {
  const mod = await orig<typeof import("./ai")>();
  return { ...mod, getAdapter: () => ({ generateText }) };
});

const html = `<html lang="de"><head><title>Café Sonnenschein</title><meta name="description" content="Gemütliches Café mit Terrasse in Graz."></head><body><h1>Café Sonnenschein</h1><h2>Frühstück am Wochenende</h2><p>Unser Brunch startet jeden Sonntag um neun Uhr, du bist herzlich eingeladen.</p></body></html>`;
vi.mock("./import/ssrf", async (orig) => {
  const mod = await orig<typeof import("./import/ssrf")>();
  return { ...mod, fetchPublicHtml: async (url: string) => ({ html, finalUrl: url }) };
});

import { saveKey } from "./ai-keys";
import { getBudget, setBudgetCaps } from "./budget";
import { importSource, listSuggestions } from "./sources";
import { registerUser } from "./users";
import { createWorkspace } from "./workspaces";
import type { Workspace } from "@/lib/types";

const llmReply = JSON.stringify({ suggestions: Array.from({ length: 8 }, (_, i) => ({ kind: (["text", "image", "video"] as const)[i % 3], title: `KI-Idee ${i}`, body: `Text ${i}` })) });
let ws: Workspace;

beforeEach(async () => {
  db = openDb(":memory:");
  generateText.mockReset();
  const u = await registerUser({ email: "a@x.de", name: "A", password: "geheim123" });
  const res = createWorkspace(u.id, "Café");
  if (!res.ok) throw new Error();
  ws = res.value;
});

describe("Import mit optionalem LLM über Kunden-Key", () => {
  it("ohne Key: regelbasiert, kein Hinweis, kein LLM-Aufruf", async () => {
    const r = await importSource(ws, "https://cafe.example/");
    expect(r.ok && r.value.note).toBeNull();
    expect(generateText).not.toHaveBeenCalled();
    expect(listSuggestions(ws.id).every((s) => s.origin === "rules")).toBe(true);
  });

  it("mit Key: LLM-Vorschläge (origin llm), Key wird übergeben, Kosten werden gebucht", async () => {
    saveKey("owner", ws.id, "openai", "sk-proj-abcdefghijklmnop");
    generateText.mockResolvedValue({ text: llmReply, costCents: 2 });
    const r = await importSource(ws, "https://cafe.example/");
    expect(r.ok && r.value.note).toBeNull();
    expect(generateText.mock.calls[0][0]).toBe("sk-proj-abcdefghijklmnop");
    const list = listSuggestions(ws.id);
    expect(list).toHaveLength(8);
    expect(list.every((s) => s.origin === "llm")).toBe(true);
    expect(getBudget(ws.id, "generation").spentCents).toBe(2);
  });

  it("LLM-Fehler: Fallback auf Regeln mit Hinweis, kein Verbrauch", async () => {
    saveKey("owner", ws.id, "openai", "sk-proj-abcdefghijklmnop");
    generateText.mockRejectedValue(new Error("Anbieter-Fehler (HTTP 500)"));
    const r = await importSource(ws, "https://cafe.example/");
    expect(r.ok && r.value.note).toBe("llm_failed");
    expect(listSuggestions(ws.id).every((s) => s.origin === "rules")).toBe(true);
    expect(getBudget(ws.id, "generation").spentCents).toBe(0);
  });

  it("Unbrauchbare LLM-Antwort: Fallback, aber angefallene Kosten werden trotzdem gebucht", async () => {
    saveKey("owner", ws.id, "openai", "sk-proj-abcdefghijklmnop");
    generateText.mockResolvedValue({ text: "kein json", costCents: 1 });
    const r = await importSource(ws, "https://cafe.example/");
    expect(r.ok && r.value.note).toBe("llm_failed");
    expect(getBudget(ws.id, "generation").spentCents).toBe(1);
  });

  it("Hard-Cap erreicht: kein LLM-Aufruf, Regeln und Hinweis", async () => {
    saveKey("owner", ws.id, "openai", "sk-proj-abcdefghijklmnop");
    setBudgetCaps("owner", ws.id, "generation", 0, 2);
    const r = await importSource(ws, "https://cafe.example/");
    expect(r.ok && r.value.note).toBe("llm_budget");
    expect(generateText).not.toHaveBeenCalled();
    expect(listSuggestions(ws.id).every((s) => s.origin === "rules")).toBe(true);
  });
});
