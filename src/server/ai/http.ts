import type { HttpOptions } from "./types";

export class ProviderError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = "ProviderError";
  }
}

export const defaultHttpOptions = (): HttpOptions => ({
  fetch: globalThis.fetch,
  pollMs: 4000,
  timeoutMs: 8 * 60_000,
  maxDownloadBytes: 200 * 1024 * 1024,
});

function redact(text: string, key: string) {
  let out = text.replaceAll(key, "[Key]");
  out = out.replace(/(sk|key|r8)[-_][A-Za-z0-9_\-*]{8,}/g, "[Key]");
  return out.length > 200 ? `${out.slice(0, 200)}…` : out;
}

export function describeHttpError(status: number, body: string, key: string): string {
  if (status === 401 || status === 403) return "Der Anbieter hat den Key abgelehnt (ungültig oder ohne Berechtigung).";
  if (status === 429) return "Anbieter-Limit oder Guthaben erreicht (HTTP 429). Prüfe dein Konto beim Anbieter.";
  if (status === 402) return "Beim Anbieter ist kein Guthaben vorhanden (HTTP 402).";
  return `Anbieter-Fehler (HTTP ${status})${body ? `: ${redact(body, key)}` : ""}`;
}

export async function request(o: HttpOptions, url: string, init: RequestInit, key: string): Promise<Response> {
  let res: Response;
  try {
    res = await o.fetch(url, { ...init, signal: AbortSignal.timeout(60_000) });
  } catch (e) {
    throw new ProviderError(`Anbieter nicht erreichbar: ${redact(e instanceof Error ? e.message : String(e), key)}`);
  }
  if (!res.ok) throw new ProviderError(describeHttpError(res.status, await res.text().catch(() => ""), key), res.status);
  return res;
}

export async function requestJson<T = Record<string, unknown>>(o: HttpOptions, url: string, init: RequestInit, key: string): Promise<T> {
  const res = await request(o, url, init, key);
  try {
    return (await res.json()) as T;
  } catch {
    throw new ProviderError("Unerwartete Antwort des Anbieters (kein JSON).");
  }
}

/** Lädt Ergebnisdateien nur von https-Hosts, die zum Anbieter gehören (kein Weiterreichen beliebiger URLs). */
export async function download(o: HttpOptions, url: string, hostSuffixes: string[], key: string, headers: Record<string, string> = {}) {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    throw new ProviderError("Der Anbieter lieferte eine ungültige Download-URL.");
  }
  const hostOk = hostSuffixes.some((s) => u.hostname === s || u.hostname.endsWith(`.${s}`));
  if (u.protocol !== "https:" || !hostOk) throw new ProviderError("Die Download-URL des Anbieters wurde aus Sicherheitsgründen abgelehnt.");
  const res = await request(o, u.toString(), { headers }, key);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > o.maxDownloadBytes) throw new ProviderError("Die erzeugte Datei ist zu groß.");
  return { data: buf, mime: (res.headers.get("content-type") ?? "application/octet-stream").split(";")[0].trim() };
}

export async function pollUntil<T>(o: HttpOptions, step: () => Promise<T | null>, what: string): Promise<T> {
  const deadline = Date.now() + o.timeoutMs;
  for (;;) {
    const r = await step();
    if (r !== null) return r;
    if (Date.now() > deadline) throw new ProviderError(`Zeitüberschreitung beim Warten auf ${what}.`);
    await new Promise((res) => setTimeout(res, o.pollMs));
  }
}
