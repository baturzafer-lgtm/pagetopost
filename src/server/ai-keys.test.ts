import { beforeEach, describe, expect, it, vi } from "vitest";
import { openDb, schema } from "@/db";

let db: ReturnType<typeof openDb>;
vi.mock("@/db", async (orig) => {
  const mod = await orig<typeof import("@/db")>();
  return { ...mod, getDb: () => db };
});

const testKeyMock = vi.fn();
vi.mock("./ai", async (orig) => {
  const mod = await orig<typeof import("./ai")>();
  return { ...mod, getAdapter: () => ({ testKey: testKeyMock }) };
});

import { deleteKey, getPlainKey, listKeys, saveKey, testStoredKey } from "./ai-keys";
import { registerUser } from "./users";
import { createWorkspace } from "./workspaces";

const SECRET = "sk-proj-GEHEIM-abcdefghijkl-1234";
let wsId: string;
beforeEach(async () => {
  db = openDb(":memory:");
  testKeyMock.mockReset();
  const u = await registerUser({ email: "a@x.de", name: "A", password: "geheim123" });
  const ws = createWorkspace(u.id, "Café");
  if (!ws.ok) throw new Error();
  wsId = ws.value.id;
});

describe("KI-Keys", () => {
  it("speichert verschlüsselt, zeigt nur maskiert, entschlüsselt serverintern", () => {
    const res = saveKey("owner", wsId, "openai", ` ${SECRET} `);
    expect(res.ok).toBe(true);
    const raw = db.select().from(schema.aiKeys).all()[0];
    expect(raw.encryptedKey).not.toContain("GEHEIM");
    expect(raw.maskedKey).toBe("sk-…1234");
    const listed = JSON.stringify(listKeys(wsId));
    expect(listed).not.toContain("GEHEIM");
    expect(listed).not.toContain(raw.encryptedKey);
    expect(getPlainKey(wsId, "openai")).toBe(SECRET);
  });

  it("überschreibt vorhandene Keys und setzt den Teststatus zurück", async () => {
    saveKey("owner", wsId, "openai", SECRET);
    testKeyMock.mockResolvedValue({ ok: true, message: "Key funktioniert." });
    await testStoredKey("owner", wsId, "openai");
    expect(listKeys(wsId)[0].status).toBe("valid");
    saveKey("admin", wsId, "openai", "sk-proj-NEUER-abcdefghijkl-9999");
    expect(listKeys(wsId)).toHaveLength(1);
    expect(listKeys(wsId)[0]).toMatchObject({ status: "untested", maskedKey: "sk-…9999" });
  });

  it("Key-Test speichert Ergebnis; Fehler werden als ungültig markiert", async () => {
    saveKey("owner", wsId, "gemini", "AIza-abcdefghijklmnop");
    testKeyMock.mockResolvedValue({ ok: false, message: "abgelehnt" });
    const r = await testStoredKey("owner", wsId, "gemini");
    expect(r.ok && r.value).toMatchObject({ status: "invalid", lastTestMessage: "abgelehnt" });
    expect(testKeyMock).toHaveBeenCalledWith("AIza-abcdefghijklmnop");
  });

  it("prüft Rechte, Anbieter und Format", async () => {
    expect(saveKey("editor", wsId, "openai", SECRET).ok).toBe(false);
    expect(saveKey("viewer", wsId, "openai", SECRET).ok).toBe(false);
    expect(saveKey("owner", wsId, "unbekannt", SECRET).ok).toBe(false);
    expect(saveKey("owner", wsId, "openai", "kurz").ok).toBe(false);
    expect(saveKey("owner", wsId, "openai", "mit leerzeichen drin 1234").ok).toBe(false);
    expect((await testStoredKey("editor", wsId, "openai")).ok).toBe(false);
    expect(deleteKey("editor", wsId, "openai").ok).toBe(false);
  });

  it("ist an den Workspace gebunden und löschbar", () => {
    saveKey("owner", wsId, "openai", SECRET);
    expect(getPlainKey("anderer-ws", "openai")).toBeNull();
    expect(deleteKey("owner", wsId, "openai").ok).toBe(true);
    expect(getPlainKey(wsId, "openai")).toBeNull();
  });
});
