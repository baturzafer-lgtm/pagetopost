import { describe, expect, it } from "vitest";
import { parseViennaLocal } from "./format";

describe("parseViennaLocal", () => {
  it("Winterzeit (UTC+1) und Sommerzeit (UTC+2)", () => {
    expect(parseViennaLocal("2027-01-15T10:30")?.toISOString()).toBe("2027-01-15T09:30:00.000Z");
    expect(parseViennaLocal("2027-07-15T10:30")?.toISOString()).toBe("2027-07-15T08:30:00.000Z");
  });
  it("lehnt Ungültiges ab", () => {
    expect(parseViennaLocal("")).toBeNull();
    expect(parseViennaLocal("morgen")).toBeNull();
  });
});

describe("nameFromUrl", () => {
  it("leitet einen Namen aus der Adresse ab", async () => {
    const { nameFromUrl } = await import("./format");
    expect(nameFromUrl("https://www.cafe-sonnenschein.at/menu?x=1")).toBe("cafe-sonnenschein.at");
    expect(nameFromUrl("kunde.de")).toBe("kunde.de");
    expect(nameFromUrl("http://127.0.0.1:8099/")).toBe("127.0.0.1");
    expect(nameFromUrl("")).toBe("Mein Unternehmen");
  });
});
