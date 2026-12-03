import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import zlib from "node:zlib";
import type { Readable } from "node:stream";

/** Fehler mit nutzerfreundlicher deutscher Meldung. */
export class ImportError extends Error {}

const MAX_BYTES = 2 * 1024 * 1024;
const TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 5;
const ALLOWED_PORTS = new Set(["", "80", "443"]);

const blocked = new net.BlockList();
for (const [net4, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16],
  ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) blocked.addSubnet(net4, prefix, "ipv4");
for (const [net6, prefix] of [
  ["::", 128], ["::1", 128], ["100::", 64], ["2001::", 23], ["2001:db8::", 32], ["2002::", 16],
  ["fc00::", 7], ["fe80::", 10], ["fec0::", 10], ["ff00::", 8],
] as const) blocked.addSubnet(net6, prefix, "ipv6");

/** Gibt true zurück, wenn die Adresse nicht öffentlich routbar ist (oder unlesbar). */
export function isPrivateAddress(ip: string): boolean {
  const family = net.isIP(ip);
  if (family === 0) return true;
  if (family === 4) return blocked.check(ip, "ipv4");
  const lower = ip.toLowerCase();
  const mapped = lower.match(/^(?:::ffff:|64:ff9b::)(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateAddress(mapped[1]);
  const mappedHex = lower.match(/^(?:::ffff:|64:ff9b::)([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (mappedHex) {
    const hi = parseInt(mappedHex[1], 16);
    const lo = parseInt(mappedHex[2], 16);
    return isPrivateAddress(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
  }
  if (lower.startsWith("::ffff:") || lower.startsWith("64:ff9b:")) return true;
  return blocked.check(ip, "ipv6");
}

const allowPrivate = () => process.env.IMPORT_ALLOW_PRIVATE_HOSTS === "true";

/** Prüft Syntax, Schema, Port und Hostname. DNS-Auflösung wird beim Verbinden geprüft. */
export function parseImportUrl(input: string): URL {
  const raw = input.trim();
  if (!raw) throw new ImportError("Bitte gib eine Homepage-Adresse ein.");
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    throw new ImportError("Das ist keine gültige Adresse. Beispiel: https://www.deine-seite.de");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new ImportError("Es sind nur http- und https-Adressen erlaubt.");
  if (url.username || url.password) throw new ImportError("Adressen mit Zugangsdaten sind nicht erlaubt.");
  url.hash = "";
  if (allowPrivate()) return url;
  if (!ALLOWED_PORTS.has(url.port)) throw new ImportError("Es sind nur die Standard-Ports 80 und 443 erlaubt.");
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (net.isIP(host)) {
    if (isPrivateAddress(host)) throw new ImportError("Diese Adresse ist nicht öffentlich erreichbar.");
  } else if (!host.includes(".") || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".lan")) {
    throw new ImportError("Diese Adresse ist nicht öffentlich erreichbar.");
  }
  return url;
}

/** DNS-Lookup, der private Ziele ablehnt. Die geprüfte IP wird direkt zum Verbinden genutzt (kein DNS-Rebinding). */
const safeLookup = ((hostname: string, options: dns.LookupOptions, cb: (...args: unknown[]) => void) => {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return cb(err);
    const list = addresses as dns.LookupAddress[];
    if (!allowPrivate() && (list.length === 0 || list.some((a) => isPrivateAddress(a.address)))) {
      return cb(new ImportError("Diese Adresse ist nicht öffentlich erreichbar."));
    }
    if (options.all) return cb(null, list);
    cb(null, list[0].address, list[0].family);
  });
}) as unknown as net.LookupFunction;

function decoder(encoding: string | undefined, res: Readable): Readable {
  switch (encoding?.toLowerCase()) {
    case "gzip": return res.pipe(zlib.createGunzip());
    case "deflate": return res.pipe(zlib.createInflate());
    case "br": return res.pipe(zlib.createBrotliDecompress());
    default: return res;
  }
}

function requestOnce(url: URL): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Buffer }> {
  return new Promise((resolve, reject) => {
    const lib = url.protocol === "https:" ? https : http;
    const req = lib.request(
      url,
      {
        method: "GET",
        lookup: safeLookup,
        headers: {
          "user-agent": "PageToPostBot/0.1 (Homepage-Import)",
          accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
          "accept-language": "de,en;q=0.5",
          "accept-encoding": "gzip, deflate, br",
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400) {
          res.resume();
          return resolve({ status, headers: res.headers, body: Buffer.alloc(0) });
        }
        const type = String(res.headers["content-type"] ?? "").toLowerCase();
        if (status >= 200 && status < 300 && type && !/text\/html|application\/xhtml/.test(type)) {
          res.resume();
          return reject(new ImportError("Die Adresse liefert keine Webseite (HTML)."));
        }
        const chunks: Buffer[] = [];
        let size = 0;
        const stream = decoder(res.headers["content-encoding"], res);
        stream.on("data", (c: Buffer) => {
          size += c.length;
          if (size > MAX_BYTES) {
            req.destroy();
            reject(new ImportError("Die Seite ist zu groß (max. 2 MB)."));
            return;
          }
          chunks.push(c);
        });
        stream.on("end", () => resolve({ status, headers: res.headers, body: Buffer.concat(chunks) }));
        stream.on("error", () => reject(new ImportError("Die Antwort der Seite konnte nicht gelesen werden.")));
      },
    );
    req.setTimeout(TIMEOUT_MS, () => req.destroy(new ImportError("Die Seite antwortet nicht rechtzeitig.")));
    req.on("error", (e) => {
      if (e instanceof ImportError) return reject(e);
      const code = (e as NodeJS.ErrnoException).code;
      if (code === "ENOTFOUND" || code === "EAI_AGAIN") return reject(new ImportError("Die Adresse wurde nicht gefunden."));
      reject(new ImportError("Die Seite konnte nicht abgerufen werden."));
    });
    req.end();
  });
}

function decodeHtml(body: Buffer, contentType: string | undefined): string {
  const fromHeader = contentType?.match(/charset=["']?([\w-]+)/i)?.[1];
  const fromMeta = body.subarray(0, 2048).toString("latin1").match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1];
  const label = fromHeader ?? fromMeta ?? "utf-8";
  try {
    return new TextDecoder(label).decode(body);
  } catch {
    return new TextDecoder("utf-8").decode(body);
  }
}

export interface FetchedPage {
  finalUrl: string;
  html: string;
}

/** Ruft eine öffentliche Seite SSRF-sicher ab (nur http/https, keine privaten Ziele, Limits für Größe, Zeit, Weiterleitungen). */
export async function fetchPublicHtml(input: string): Promise<FetchedPage> {
  let url = parseImportUrl(input);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const res = await requestOnce(url);
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.location;
      if (!location) throw new ImportError("Die Weiterleitung der Seite ist ungültig.");
      url = parseImportUrl(new URL(location, url).toString());
      continue;
    }
    if (res.status < 200 || res.status >= 300) throw new ImportError(`Die Seite antwortet mit Fehler ${res.status}.`);
    return { finalUrl: url.toString(), html: decodeHtml(res.body, res.headers["content-type"]) };
  }
  throw new ImportError("Zu viele Weiterleitungen.");
}
