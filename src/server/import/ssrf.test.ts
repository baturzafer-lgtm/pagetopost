import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { fetchPublicHtml, ImportError, isPrivateAddress, parseImportUrl } from "./ssrf";

describe("isPrivateAddress", () => {
  it.each([
    "127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1",
    "::1", "::", "fe80::1", "fc00::1", "fd12:3456::1", "::ffff:127.0.0.1", "::ffff:7f00:1", "64:ff9b::a00:1", "2002:7f00:1::1", "not-an-ip",
  ])("blockt %s", (ip) => expect(isPrivateAddress(ip)).toBe(true));

  it.each(["8.8.8.8", "93.184.216.34", "1.1.1.1", "2606:4700:4700::1111", "172.32.0.1"])("erlaubt %s", (ip) =>
    expect(isPrivateAddress(ip)).toBe(false),
  );
});

describe("parseImportUrl", () => {
  it("ergänzt https und entfernt Hash", () => {
    expect(parseImportUrl("example.com/a#x").toString()).toBe("https://example.com/a");
  });
  it.each([
    "ftp://example.com", "file:///etc/passwd", "javascript:alert(1)", "http://localhost", "http://127.0.0.1", "http://2130706433",
    "http://0x7f.1", "http://[::1]/", "http://169.254.169.254/latest/meta-data", "http://intranet/", "http://foo.internal", "http://user:pw@example.com",
    "https://example.com:8443", "http://10.0.0.1", "http://[::ffff:192.168.0.1]/", "",
  ])("lehnt %s ab", (u) => expect(() => parseImportUrl(u)).toThrow(ImportError));
});

describe("fetchPublicHtml", () => {
  let server: http.Server | undefined;
  afterEach(() => {
    delete process.env.IMPORT_ALLOW_PRIVATE_HOSTS;
    server?.close();
  });

  it("blockt localhost standardmäßig, auch über DNS-Namen", async () => {
    await expect(fetchPublicHtml("http://localtest.me/")).rejects.toBeInstanceOf(ImportError);
    await expect(fetchPublicHtml("http://127.0.0.1:1/")).rejects.toBeInstanceOf(ImportError);
  });

  it("folgt Weiterleitungen, prüft jede und liefert HTML (mit Dev-Freigabe)", async () => {
    server = http.createServer((req, res) => {
      if (req.url === "/start") { res.writeHead(302, { location: "/ziel" }); return res.end(); }
      if (req.url === "/intern") { res.writeHead(302, { location: "file:///etc/passwd" }); return res.end(); }
      if (req.url === "/json") { res.writeHead(200, { "content-type": "application/json" }); return res.end("{}"); }
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end("<html><title>Hallo</title></html>");
    });
    await new Promise<void>((r) => server!.listen(0, "127.0.0.1", r));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    process.env.IMPORT_ALLOW_PRIVATE_HOSTS = "true";
    const page = await fetchPublicHtml(`${base}/start`);
    expect(page.finalUrl).toBe(`${base}/ziel`);
    expect(page.html).toContain("Hallo");
    await expect(fetchPublicHtml(`${base}/intern`)).rejects.toThrow(/http/);
    await expect(fetchPublicHtml(`${base}/json`)).rejects.toThrow(/HTML/);
  });
});
