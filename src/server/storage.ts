import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

/** Storage-Abstraktion für erzeugte Assets. Lokal im Dev-Verzeichnis; später z. B. S3/R2 über dieselbe Schnittstelle. */
export interface StorageDriver {
  put(key: string, data: Buffer): Promise<void>;
  get(key: string): Promise<Buffer>;
  delete(key: string): Promise<void>;
}

const KEY_RE = /^[A-Za-z0-9][A-Za-z0-9_./-]*$/;

export function localStorageDriver(root: string): StorageDriver {
  const base = path.resolve(root);
  const resolve = (key: string) => {
    if (!KEY_RE.test(key) || key.includes("..")) throw new Error("Ungültiger Storage-Key.");
    const full = path.resolve(base, key);
    if (!full.startsWith(base + path.sep)) throw new Error("Ungültiger Storage-Key.");
    return full;
  };
  return {
    async put(key, data) {
      const file = resolve(key);
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, data);
    },
    get: (key) => readFile(resolve(key)),
    delete: (key) => rm(resolve(key), { force: true }),
  };
}

let driver: StorageDriver | undefined;

export function getStorage(): StorageDriver {
  driver ??= localStorageDriver(process.env.ASSET_DIR ?? "./data/assets");
  return driver;
}

export function setStorageForTests(d: StorageDriver | undefined) {
  driver = d;
}
