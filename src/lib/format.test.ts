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
