import { createHash, randomBytes } from "node:crypto";
import type { SocialTokens } from "./types";

export const form = (data: Record<string, string | undefined>) =>
  new URLSearchParams(Object.entries(data).filter((e): e is [string, string] => e[1] !== undefined)).toString();

export const formHeaders = { "Content-Type": "application/x-www-form-urlencoded" };

export function pkcePair() {
  const verifier = randomBytes(48).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

export const expiresAtFrom = (seconds: number | undefined, now = Date.now()) => (seconds ? new Date(now + seconds * 1000).toISOString() : undefined);

export function tokensFrom(res: { access_token?: string; refresh_token?: string; expires_in?: number }, fallbackRefresh?: string): SocialTokens {
  if (!res.access_token) throw new Error("Der Anbieter hat keinen Zugriffstoken geliefert.");
  return { accessToken: res.access_token, refreshToken: res.refresh_token ?? fallbackRefresh, expiresAt: expiresAtFrom(res.expires_in) };
}
