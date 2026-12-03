import { describe, expect, it } from "vitest";
import { computeAccess, GRACE_MS, type SubscriptionState } from "./access-logic";

const DAY = 86_400_000;
const now = new Date("2027-03-10T12:00:00Z");
const created = (daysAgo: number) => new Date(now.getTime() - daysAgo * DAY).toISOString();
const sub = (over: Partial<SubscriptionState> = {}): SubscriptionState => ({ status: "active", planMonths: 3, currentPeriodEnd: new Date(now.getTime() + 30 * DAY).toISOString(), cancelAtPeriodEnd: false, source: "stripe", ...over });
const run = (subscription: SubscriptionState | null, daysOld = 1) => computeAccess({ subscription, workspaceCreatedAt: created(daysOld), trialDays: 14, now });

describe("Zugriff / Gating", () => {
  it("Testzeitraum: voller Zugriff, Warnung kurz vor Ende, danach schreibgeschützt", () => {
    expect(run(null, 1)).toMatchObject({ level: "full", reason: "trial", daysLeft: 13, warning: null });
    expect(run(null, 12)).toMatchObject({ level: "full", reason: "trial", warning: expect.stringContaining("endet") });
    expect(run(null, 14)).toMatchObject({ level: "readonly", reason: "trial_expired" });
    expect(run(null, 40).message).toContain("schreibgeschützt");
  });
  it("aktives Abo: voll; gekündigt bis Periodenende: voll mit Warnung", () => {
    expect(run(sub())).toMatchObject({ level: "full", reason: "subscription", warning: null });
    expect(run(sub({ cancelAtPeriodEnd: true }))).toMatchObject({ level: "full", reason: "ending", warning: expect.stringContaining("gekündigt") });
  });
  it("Abo nach Periodenende: Kulanz, danach nur Lesen", () => {
    const end = new Date(now.getTime() - 1 * DAY).toISOString();
    expect(run(sub({ currentPeriodEnd: end })).level).toBe("full");
    const longAgo = new Date(now.getTime() - GRACE_MS - DAY).toISOString();
    expect(run(sub({ currentPeriodEnd: longAgo }))).toMatchObject({ level: "readonly" });
  });
  it("Zahlung offen: Kulanz mit Warnung, danach nur Lesen", () => {
    expect(run(sub({ status: "past_due" }))).toMatchObject({ level: "full", reason: "past_due", warning: expect.stringContaining("Zahlung") });
    expect(run(sub({ status: "past_due", currentPeriodEnd: new Date(now.getTime() - 10 * DAY).toISOString() })).level).toBe("readonly");
  });
  it("beendetes oder unvollständiges Abo: nur Lesen, Testzeitraum lebt nicht wieder auf", () => {
    expect(run(sub({ status: "canceled" }), 1)).toMatchObject({ level: "readonly", reason: "canceled" });
    expect(run(sub({ status: "incomplete" }), 1)).toMatchObject({ level: "readonly", reason: "incomplete" });
  });
});
