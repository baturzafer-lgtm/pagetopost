import type { SocialPlatform } from "@/lib/types";

export interface SocialTokens {
  accessToken: string;
  refreshToken?: string;
  /** ISO-Zeitpunkt, an dem der Access-Token abläuft. Fehlt bei unbefristeten Tokens (z. B. Meta-Seiten-Token). */
  expiresAt?: string;
}

export interface ConnectedProfile {
  tokens: SocialTokens;
  handle: string;
  /** Seiten-, Instagram-, Kanal- oder Nutzer-ID bei der Plattform. */
  externalId: string;
}

export interface PublishMedia {
  kind: "image" | "video";
  mime: string;
  data: Buffer;
  /** Öffentlich erreichbare, signierte URL; Meta und TikTok laden die Datei selbst von dort. */
  publicUrl: string;
}

export interface PublishInput {
  caption: string;
  media: PublishMedia | null;
}

export interface PublishResult {
  externalId: string;
  url: string | null;
}

export interface SocialCapabilities {
  image: boolean;
  video: boolean;
  /** Text ohne Medien möglich? */
  textOnly: boolean;
  /** Beitrag kann über die API wieder gelöscht werden. */
  delete: boolean;
  maxCaption: number;
}

export interface AccountRef {
  tokens: SocialTokens;
  externalId: string;
}

export interface SocialAdapter {
  platform: SocialPlatform;
  label: string;
  capabilities: SocialCapabilities;
  /** Env-Variablen, die für den echten Adapter gesetzt sein müssen. */
  envVars: string[];
  isConfigured(): boolean;
  authUrl(p: { state: string; redirectUri: string; codeChallenge: string }): string;
  connect(p: { code: string; redirectUri: string; codeVerifier: string }): Promise<ConnectedProfile>;
  refresh?(account: AccountRef): Promise<SocialTokens>;
  publish(account: AccountRef, input: PublishInput): Promise<PublishResult>;
  remove?(account: AccountRef, externalPostId: string): Promise<void>;
}
