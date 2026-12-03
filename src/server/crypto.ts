import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const VERSION = "v1";
const IV_BYTES = 12;

/** Schlüssel aus `APP_ENCRYPTION_KEY` (32 Byte, base64 oder 64 Hex-Zeichen). In Produktion Pflicht. */
export function loadEncryptionKey(raw = process.env.APP_ENCRYPTION_KEY, env = process.env.NODE_ENV): Buffer {
  if (!raw) {
    if (env === "production") throw new Error("APP_ENCRYPTION_KEY ist nicht gesetzt.");
    // Nur für lokale Entwicklung; verschlüsselte Daten sind damit nicht geschützt.
    return createHash("sha256").update("pagetopost-dev-only-insecure-key").digest();
  }
  const key = /^[0-9a-f]{64}$/i.test(raw) ? Buffer.from(raw, "hex") : Buffer.from(raw, "base64");
  if (key.length !== 32) throw new Error("APP_ENCRYPTION_KEY muss 32 Byte lang sein (base64 oder 64 Hex-Zeichen).");
  return key;
}

/**
 * AES-256-GCM. `context` (z. B. Workspace + Provider) wird als Additional Authenticated Data gebunden,
 * damit ein kopierter Chiffretext in einem anderen Kontext nicht entschlüsselt werden kann.
 */
export function encryptSecret(plain: string, context: string, key = loadEncryptionKey()): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(context));
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [VERSION, iv.toString("base64"), cipher.getAuthTag().toString("base64"), data.toString("base64")].join(".");
}

export function decryptSecret(blob: string, context: string, key = loadEncryptionKey()): string {
  const [version, iv, tag, data] = blob.split(".");
  if (version !== VERSION || !iv || !tag || !data) throw new Error("Ungültiges Format des verschlüsselten Werts.");
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64"));
  decipher.setAAD(Buffer.from(context));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
}

/** Anzeige-Maske: Anfang und Ende, Rest verborgen. Kurze Werte werden komplett verborgen. */
export function maskSecret(plain: string): string {
  const s = plain.trim();
  if (s.length < 12) return "••••••••";
  return `${s.slice(0, 3)}…${s.slice(-4)}`;
}
