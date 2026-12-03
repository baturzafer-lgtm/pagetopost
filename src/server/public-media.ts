import { createHmac, timingSafeEqual } from "node:crypto";
import { loadEncryptionKey } from "./crypto";

const TTL_MS = 60 * 60_000;

const mac = (payload: string) => createHmac("sha256", loadEncryptionKey()).update(`public-media:${payload}`).digest("base64url");

/** Kurzlebiger, signierter Link, damit Meta/TikTok ein Medium selbst abrufen können. Enthält keine Zugangsdaten. */
export function signMediaToken(workspaceId: string, assetId: string, now = Date.now(), ttlMs = TTL_MS): string {
  const payload = Buffer.from(JSON.stringify({ w: workspaceId, a: assetId, e: now + ttlMs })).toString("base64url");
  return `${payload}.${mac(payload)}`;
}

export function verifyMediaToken(token: string, now = Date.now()): { workspaceId: string; assetId: string } | null {
  const [payload, sig, extra] = token.split(".");
  if (!payload || !sig || extra !== undefined) return null;
  const expected = Buffer.from(mac(payload));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const { w, a, e } = JSON.parse(Buffer.from(payload, "base64url").toString()) as { w?: unknown; a?: unknown; e?: unknown };
    if (typeof w !== "string" || typeof a !== "string" || typeof e !== "number" || e < now) return null;
    return { workspaceId: w, assetId: a };
  } catch {
    return null;
  }
}

export const publicMediaUrl = (workspaceId: string, assetId: string) =>
  `${(process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "")}/api/public-media/${signMediaToken(workspaceId, assetId)}`;
