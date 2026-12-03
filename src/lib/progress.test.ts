import { describe, expect, it } from "vitest";
import { nextStep, type ProgressFacts } from "./progress";

const base: ProgressFacts = { readySources: 0, suggestions: 0, runningJobs: 0, doneMedia: 0, channels: 0, openPosts: 0, failedPosts: 0, postedPosts: 0, firstMediumId: null };
const s = (o: Partial<ProgressFacts>) => nextStep({ ...base, ...o });

describe("nextStep", () => {
  it("führt vom leeren Workspace bis zum ersten Post", () => {
    expect(s({})).toMatchObject({ current: 1, href: "/quellen" });
    expect(s({ readySources: 1 })).toMatchObject({ current: 2, href: "/quellen", cta: "Zur Website" });
    expect(s({ readySources: 1, suggestions: 5 })).toMatchObject({ current: 2, href: "/vorschlaege" });
    expect(s({ readySources: 1, suggestions: 5, runningJobs: 1 })).toMatchObject({ current: 3, href: "/medien" });
    expect(s({ readySources: 1, suggestions: 5, doneMedia: 1 })).toMatchObject({ current: 4, href: "/social" });
    expect(s({ readySources: 1, suggestions: 5, doneMedia: 1, channels: 1, firstMediumId: "m1" })).toMatchObject({ current: 4, href: "/pipeline?medium=m1" });
    expect(s({ readySources: 1, doneMedia: 1, channels: 1, openPosts: 1 })).toMatchObject({ current: 4, href: "/pipeline", cta: "Freigeben und posten" });
    expect(s({ readySources: 1, doneMedia: 1, channels: 1, postedPosts: 1 })).toMatchObject({ current: 5, href: "/vorschlaege" });
  });
  it("Fehler und offene Beiträge haben Vorrang vor „fertig“", () => {
    expect(s({ readySources: 1, postedPosts: 1, failedPosts: 1 })).toMatchObject({ current: 4, title: expect.stringContaining("nicht gesendet") });
    expect(s({ readySources: 1, postedPosts: 1, openPosts: 1 }).current).toBe(4);
  });
  it("markiert erledigte Schritte", () => {
    expect(s({ readySources: 1, suggestions: 2, doneMedia: 1 }).steps.map((x) => x.done)).toEqual([true, true, true, false]);
    expect(s({ readySources: 1, suggestions: 2 }).steps.map((x) => x.done)).toEqual([true, false, false, false]);
  });
});
