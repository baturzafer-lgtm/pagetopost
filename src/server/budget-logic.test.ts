import { describe, expect, it } from "vitest";
import { budgetLevel, checkSpend, DEFAULT_CAPS, parseEuroToCents, periodOf, validateCaps } from "./budget-logic";

const caps = { softCapCents: 2000, hardCapCents: 3000 };
const usage = (spent: number, reserved = 0) => ({ ...caps, spentCents: spent, reservedCents: reserved });

describe("Budget-Stufen", () => {
  it("ok / soft / stopped an den Grenzen", () => {
    expect(budgetLevel(1999, caps)).toBe("ok");
    expect(budgetLevel(2000, caps)).toBe("soft");
    expect(budgetLevel(2999, caps)).toBe("soft");
    expect(budgetLevel(3000, caps)).toBe("stopped");
  });
});

describe("checkSpend", () => {
  it("erlaubt Vorgänge unter dem Soft-Cap ohne Warnung", () => {
    expect(checkSpend(usage(0), 400)).toEqual({ allowed: true, levelAfter: "ok" });
  });
  it("warnt, wenn der Vorgang das Soft-Cap erreicht", () => {
    expect(checkSpend(usage(1700), 400)).toEqual({ allowed: true, levelAfter: "soft" });
  });
  it("erlaubt exakt bis zum Hard-Cap, blockt darüber", () => {
    expect(checkSpend(usage(2600), 400).allowed).toBe(true);
    expect(checkSpend(usage(2601), 400)).toEqual({ allowed: false, reason: "would_exceed_hard_cap" });
  });
  it("stoppt bei erreichtem Hard-Cap, auch für kostenlose Schätzungen", () => {
    expect(checkSpend(usage(3000), 0)).toEqual({ allowed: false, reason: "hard_cap_reached" });
    expect(checkSpend(usage(3500), 10)).toEqual({ allowed: false, reason: "hard_cap_reached" });
  });
  it("rechnet reservierte Kosten laufender Jobs mit", () => {
    expect(checkSpend(usage(1000, 1900), 200)).toEqual({ allowed: false, reason: "would_exceed_hard_cap" });
    expect(checkSpend(usage(1000, 2000), 0)).toEqual({ allowed: false, reason: "hard_cap_reached" });
  });
});

describe("Limits und Eingaben", () => {
  it("validiert Caps", () => {
    expect(validateCaps(2000, 3000)).toBeNull();
    expect(validateCaps(0, 0)).toBeNull();
    expect(validateCaps(3000, 2000)).toMatch(/Warnlimit/);
    expect(validateCaps(-1, 100)).toMatch(/gültige/);
    expect(validateCaps(1.5, 100)).toMatch(/gültige/);
    expect(validateCaps(100, 2_000_000)).toMatch(/zu hoch/);
    expect(validateCaps(DEFAULT_CAPS.generation.softCapCents, DEFAULT_CAPS.generation.hardCapCents)).toBeNull();
  });
  it("parst Euro-Beträge", () => {
    expect(parseEuroToCents("12,50")).toBe(1250);
    expect(parseEuroToCents("12.5")).toBe(1250);
    expect(parseEuroToCents("1.000,00")).toBe(100000);
    expect(parseEuroToCents("30")).toBe(3000);
    expect(parseEuroToCents("abc")).toBeNull();
    expect(parseEuroToCents("-5")).toBeNull();
    expect(parseEuroToCents("1,234")).toBeNull();
  });
  it("bestimmt den Monat in Wiener Zeit", () => {
    expect(periodOf(new Date("2026-12-15T12:00:00Z"))).toBe("2026-12");
    expect(periodOf(new Date("2026-11-30T23:30:00Z"))).toBe("2026-12");
    expect(periodOf(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01");
  });
});
