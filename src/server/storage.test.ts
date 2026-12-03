import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { localStorageDriver } from "./storage";

let dir: string;
const ready = mkdtemp(path.join(os.tmpdir(), "ptp-"));
afterAll(async () => rm(await ready, { recursive: true, force: true }));

describe("lokales Storage", () => {
  it("speichert, liest und löscht", async () => {
    dir = await ready;
    const s = localStorageDriver(dir);
    await s.put("ws1/job1/a.bin", Buffer.from("hallo"));
    expect((await s.get("ws1/job1/a.bin")).toString()).toBe("hallo");
    await s.delete("ws1/job1/a.bin");
    await expect(s.get("ws1/job1/a.bin")).rejects.toThrow();
  });
  it("lehnt Pfad-Tricks ab", async () => {
    const s = localStorageDriver(await ready);
    for (const k of ["../x", "a/../../x", "/etc/passwd", "", "a\\b"]) await expect(s.put(k, Buffer.from("x"))).rejects.toThrow(/Ungültiger/);
  });
});
