import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, loadEncryptionKey, maskSecret } from "./crypto";

const key = randomBytes(32);

describe("Verschlüsselung (AES-256-GCM)", () => {
  it("Roundtrip liefert den Klartext, Chiffretext enthält ihn nicht", () => {
    const secret = "sk-test-1234567890abcdef";
    const blob = encryptSecret(secret, "ws1:openai", key);
    expect(blob).not.toContain(secret);
    expect(blob.startsWith("v1.")).toBe(true);
    expect(decryptSecret(blob, "ws1:openai", key)).toBe(secret);
  });

  it("nutzt pro Aufruf einen neuen IV", () => {
    expect(encryptSecret("x", "c", key)).not.toBe(encryptSecret("x", "c", key));
  });

  it("scheitert bei falschem Kontext, falschem Schlüssel und manipulierten Daten", () => {
    const blob = encryptSecret("geheim", "ws1:openai", key);
    expect(() => decryptSecret(blob, "ws2:openai", key)).toThrow();
    expect(() => decryptSecret(blob, "ws1:openai", randomBytes(32))).toThrow();
    const parts = blob.split(".");
    parts[3] = Buffer.from("manipuliert").toString("base64");
    expect(() => decryptSecret(parts.join("."), "ws1:openai", key)).toThrow();
    expect(() => decryptSecret("kaputt", "ws1:openai", key)).toThrow();
  });

  it("lädt Schlüssel als base64 oder Hex und lehnt falsche Längen ab", () => {
    const k = randomBytes(32);
    expect(loadEncryptionKey(k.toString("base64"), "production").equals(k)).toBe(true);
    expect(loadEncryptionKey(k.toString("hex"), "production").equals(k)).toBe(true);
    expect(() => loadEncryptionKey("zu-kurz", "production")).toThrow(/32 Byte/);
  });

  it("verlangt in Produktion einen Schlüssel, in Entwicklung gibt es einen Fallback", () => {
    expect(() => loadEncryptionKey("", "production")).toThrow(/nicht gesetzt/);
    expect(loadEncryptionKey("", "development")).toHaveLength(32);
  });

  it("maskiert Schlüssel", () => {
    expect(maskSecret("sk-proj-abcdefghijklmnop1234")).toBe("sk-…1234");
    expect(maskSecret("kurz")).toBe("••••••••");
  });
});
