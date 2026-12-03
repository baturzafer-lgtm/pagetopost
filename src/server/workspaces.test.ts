import { beforeEach, describe, expect, it, vi } from "vitest";
import { openDb } from "@/db";

let db: ReturnType<typeof openDb>;
vi.mock("@/db", async (orig) => {
  const mod = await orig<typeof import("@/db")>();
  return { ...mod, getDb: () => db };
});

import { acceptInvite, changeMemberRole, createInvite, createWorkspace, getMembership, listMembers, removeMember } from "./workspaces";
import { registerUser } from "./users";

async function user(email: string) {
  return registerUser({ email, name: email.split("@")[0], password: "geheim123" });
}

beforeEach(() => {
  db = openDb(":memory:");
});

describe("Workspaces & Einladungen", () => {
  it("legt Workspace mit Inhaber:in an und erlaubt nur einen pro Nutzer", async () => {
    const owner = await user("owner@x.de");
    const res = createWorkspace(owner.id, "Café");
    expect(res.ok).toBe(true);
    expect(getMembership(owner.id)?.role).toBe("owner");
    expect(createWorkspace(owner.id, "Zweiter").ok).toBe(false);
  });

  it("Einladung per Token: Admin kann einladen, Einladung wird einmalig angenommen", async () => {
    const owner = await user("owner@x.de");
    const ws = createWorkspace(owner.id, "Café");
    if (!ws.ok) throw new Error();
    const inv = createInvite("owner", ws.value.id, owner.id, "Neu@X.de", "admin");
    if (!inv.ok) throw new Error(inv.error);
    const guest = await user("neu@x.de");
    expect(acceptInvite(guest.id, inv.value.token).ok).toBe(true);
    expect(getMembership(guest.id)?.role).toBe("admin");
    const other = await user("other@x.de");
    expect(acceptInvite(other.id, inv.value.token).ok).toBe(false);
    expect(listMembers(ws.value.id)).toHaveLength(2);
  });

  it("Rechte: Redaktion darf nicht einladen, Admin darf Admins nicht entfernen, Inhaber:in nie entfernt", async () => {
    const owner = await user("owner@x.de");
    const ws = createWorkspace(owner.id, "Café");
    if (!ws.ok) throw new Error();
    expect(createInvite("editor", ws.value.id, owner.id, "a@x.de", "viewer").ok).toBe(false);
    expect(createInvite("owner", ws.value.id, owner.id, "a@x.de", "owner").ok).toBe(false);

    const mk = async (email: string, role: string) => {
      const u = await user(email);
      const inv = createInvite("owner", ws.value.id, owner.id, email, role);
      if (!inv.ok) throw new Error();
      acceptInvite(u.id, inv.value.token);
      return u;
    };
    const admin = await mk("admin@x.de", "admin");
    const admin2 = await mk("admin2@x.de", "admin");
    const members = listMembers(ws.value.id);
    const idOf = (uid: string) => members.find((m) => m.userId === uid)!.id;
    expect(removeMember({ role: "admin", userId: admin.id }, ws.value.id, idOf(admin2.id)).ok).toBe(false);
    expect(removeMember({ role: "admin", userId: admin.id }, ws.value.id, idOf(owner.id)).ok).toBe(false);
    expect(changeMemberRole({ role: "owner", userId: owner.id }, ws.value.id, idOf(admin2.id), "editor").ok).toBe(true);
    expect(removeMember({ role: "owner", userId: owner.id }, ws.value.id, idOf(admin2.id)).ok).toBe(true);
  });
});
