import { beforeEach, describe, expect, it, vi } from "vitest";
import { openDb } from "@/db";

let db: ReturnType<typeof openDb>;
vi.mock("@/db", async (orig) => {
  const mod = await orig<typeof import("@/db")>();
  return { ...mod, getDb: () => db };
});

import { getBudget, getBudgets, recordUsage, setBudgetCaps } from "./budget";
import { registerUser } from "./users";
import { createWorkspace } from "./workspaces";

let wsId: string;
beforeEach(async () => {
  db = openDb(":memory:");
  const u = await registerUser({ email: "a@x.de", name: "A", password: "geheim123" });
  const ws = createWorkspace(u.id, "Café");
  if (!ws.ok) throw new Error();
  wsId = ws.value.id;
});

describe("Budgets in der DB", () => {
  it("legt Standard-Limits an und startet bei 0 Verbrauch", () => {
    const [gen, ads] = getBudgets(wsId);
    expect(gen).toMatchObject({ scope: "generation", softCapCents: 2000, hardCapCents: 3000, spentCents: 0, reservedCents: 0 });
    expect(ads.scope).toBe("ads");
  });

  it("summiert Verbrauch pro Monat und trennt Monate sowie Scopes", () => {
    recordUsage(db, { workspaceId: wsId, scope: "generation", costCents: 150, note: "a" }, new Date("2026-12-03T10:00:00Z"));
    recordUsage(db, { workspaceId: wsId, scope: "generation", costCents: 50, note: "b" }, new Date("2026-12-20T10:00:00Z"));
    recordUsage(db, { workspaceId: wsId, scope: "ads", costCents: 999, note: "c" }, new Date("2026-12-20T10:00:00Z"));
    recordUsage(db, { workspaceId: wsId, scope: "generation", costCents: 700, note: "alt" }, new Date("2026-11-20T10:00:00Z"));
    const dec = new Date("2026-12-25T10:00:00Z");
    expect(getBudget(wsId, "generation", dec).spentCents).toBe(200);
    expect(getBudget(wsId, "ads", dec).spentCents).toBe(999);
    expect(getBudget(wsId, "generation", new Date("2026-11-25T10:00:00Z")).spentCents).toBe(700);
    expect(getBudget(wsId, "generation", new Date("2027-01-25T10:00:00Z")).spentCents).toBe(0);
  });

  it("nur Admin/Inhaber ändern Limits, ungültige Limits werden abgelehnt", () => {
    expect(setBudgetCaps("editor", wsId, "generation", 100, 200).ok).toBe(false);
    expect(setBudgetCaps("admin", wsId, "generation", 300, 200).ok).toBe(false);
    expect(setBudgetCaps("admin", wsId, "generation", 500, 800).ok).toBe(true);
    expect(getBudget(wsId, "generation")).toMatchObject({ softCapCents: 500, hardCapCents: 800 });
  });
});
