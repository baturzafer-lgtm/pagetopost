import { randomBytes } from "node:crypto";
import { and, asc, eq, gt, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Invite, Member, Role, StyleCriteria, Workspace } from "@/lib/types";
import { assignableRoles, canManageMember, canManageTeam } from "./permissions";
import { normalizeEmail } from "./users";

const { workspaces, members, invites, users } = schema;

export type Result<T = undefined> = ({ ok: true } & (T extends undefined ? object : { value: T })) | { ok: false; error: string };

const fail = (error: string) => ({ ok: false as const, error });
const INVITE_TTL_MS = 7 * 24 * 3600 * 1000;

type WorkspaceRow = typeof workspaces.$inferSelect;

const toWorkspace = (w: WorkspaceRow): Workspace => ({
  id: w.id,
  name: w.name,
  ownerId: w.ownerId,
  createdAt: w.createdAt,
  style: { mode: w.styleMode, tonality: w.styleTonality, people: w.stylePeople, rooms: w.styleRooms },
});

export function getMembership(userId: string): { workspace: Workspace; role: Role; memberId: string } | null {
  const row = getDb()
    .select({ workspace: workspaces, role: members.role, memberId: members.id })
    .from(members)
    .innerJoin(workspaces, eq(members.workspaceId, workspaces.id))
    .where(eq(members.userId, userId))
    .get();
  return row ? { workspace: toWorkspace(row.workspace), role: row.role, memberId: row.memberId } : null;
}

export function createWorkspace(userId: string, name: string, style?: Partial<StyleCriteria>): Result<Workspace> {
  if (getMembership(userId)) return fail("Du gehörst bereits zu einem Workspace.");
  const trimmed = name.trim();
  if (trimmed.length < 2) return fail("Bitte gib dem Workspace einen Namen (mind. 2 Zeichen).");
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const db = getDb();
  db.transaction((tx) => {
    tx.insert(workspaces)
      .values({
        id,
        name: trimmed.slice(0, 80),
        ownerId: userId,
        createdAt: now,
        styleMode: style?.mode ?? "auto",
        styleTonality: style?.tonality ?? "",
        stylePeople: style?.people ?? "",
        styleRooms: style?.rooms ?? "",
      })
      .run();
    tx.insert(members).values({ id: crypto.randomUUID(), workspaceId: id, userId, role: "owner", createdAt: now }).run();
  });
  return { ok: true, value: toWorkspace(db.select().from(workspaces).where(eq(workspaces.id, id)).get()!) };
}

export function updateWorkspace(workspaceId: string, patch: { name?: string; style?: StyleCriteria }) {
  const set: Partial<typeof workspaces.$inferInsert> = {};
  if (patch.name) set.name = patch.name.trim().slice(0, 80);
  if (patch.style) {
    set.styleMode = patch.style.mode;
    set.styleTonality = patch.style.tonality.slice(0, 200);
    set.stylePeople = patch.style.people.slice(0, 300);
    set.styleRooms = patch.style.rooms.slice(0, 300);
  }
  if (Object.keys(set).length) getDb().update(workspaces).set(set).where(eq(workspaces.id, workspaceId)).run();
}

export function listMembers(workspaceId: string): Member[] {
  return getDb()
    .select({ id: members.id, workspaceId: members.workspaceId, userId: members.userId, role: members.role, name: users.name, email: users.email })
    .from(members)
    .innerJoin(users, eq(members.userId, users.id))
    .where(eq(members.workspaceId, workspaceId))
    .orderBy(asc(members.createdAt))
    .all();
}

export function listPendingInvites(workspaceId: string): Invite[] {
  const now = new Date().toISOString();
  return getDb()
    .select()
    .from(invites)
    .where(and(eq(invites.workspaceId, workspaceId), isNull(invites.acceptedAt), gt(invites.expiresAt, now)))
    .orderBy(asc(invites.createdAt))
    .all();
}

export function createInvite(actorRole: Role, workspaceId: string, invitedBy: string, emailRaw: string, role: string): Result<Invite> {
  if (!canManageTeam(actorRole)) return fail("Dafür fehlen dir die Rechte.");
  const email = normalizeEmail(emailRaw);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("Bitte gib eine gültige E-Mail-Adresse ein.");
  const allowed = assignableRoles(actorRole);
  const invRole = allowed.find((r) => r === role);
  if (!invRole) return fail("Diese Rolle darfst du nicht vergeben.");
  const db = getDb();
  const already = db
    .select({ id: members.id })
    .from(members)
    .innerJoin(users, eq(members.userId, users.id))
    .where(and(eq(members.workspaceId, workspaceId), eq(users.email, email)))
    .get();
  if (already) return fail("Diese Person ist bereits im Team.");
  db.delete(invites).where(and(eq(invites.workspaceId, workspaceId), eq(invites.email, email), isNull(invites.acceptedAt))).run();
  const now = Date.now();
  const invite: Invite = {
    id: crypto.randomUUID(),
    workspaceId,
    email,
    role: invRole,
    token: randomBytes(24).toString("base64url"),
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + INVITE_TTL_MS).toISOString(),
  };
  db.insert(invites).values({ ...invite, invitedBy }).run();
  return { ok: true, value: invite };
}

export function revokeInvite(actorRole: Role, workspaceId: string, inviteId: string): Result {
  if (!canManageTeam(actorRole)) return fail("Dafür fehlen dir die Rechte.");
  getDb().delete(invites).where(and(eq(invites.id, inviteId), eq(invites.workspaceId, workspaceId))).run();
  return { ok: true };
}

export function getInviteByToken(token: string) {
  const now = new Date().toISOString();
  return getDb()
    .select({ invite: invites, workspaceName: workspaces.name })
    .from(invites)
    .innerJoin(workspaces, eq(invites.workspaceId, workspaces.id))
    .where(and(eq(invites.token, token), isNull(invites.acceptedAt), gt(invites.expiresAt, now)))
    .get();
}

export function acceptInvite(userId: string, token: string): Result<{ workspaceName: string }> {
  const found = getInviteByToken(token);
  if (!found) return fail("Die Einladung ist ungültig oder abgelaufen.");
  if (getMembership(userId)) return fail("Du gehörst bereits zu einem Workspace und kannst keinem weiteren beitreten.");
  const now = new Date().toISOString();
  getDb().transaction((tx) => {
    tx.insert(members).values({ id: crypto.randomUUID(), workspaceId: found.invite.workspaceId, userId, role: found.invite.role, createdAt: now }).run();
    tx.update(invites).set({ acceptedAt: now }).where(eq(invites.id, found.invite.id)).run();
  });
  return { ok: true, value: { workspaceName: found.workspaceName } };
}

function getTarget(workspaceId: string, memberId: string) {
  return getDb().select().from(members).where(and(eq(members.id, memberId), eq(members.workspaceId, workspaceId))).get();
}

export function changeMemberRole(actor: { role: Role; userId: string }, workspaceId: string, memberId: string, role: string): Result {
  const target = getTarget(workspaceId, memberId);
  if (!target) return fail("Mitglied nicht gefunden.");
  if (!canManageMember(actor.role, target.role, target.userId === actor.userId)) return fail("Diese Rolle darfst du nicht ändern.");
  const newRole = assignableRoles(actor.role).find((r) => r === role);
  if (!newRole) return fail("Diese Rolle darfst du nicht vergeben.");
  getDb().update(members).set({ role: newRole }).where(eq(members.id, memberId)).run();
  return { ok: true };
}

export function removeMember(actor: { role: Role; userId: string }, workspaceId: string, memberId: string): Result {
  const target = getTarget(workspaceId, memberId);
  if (!target) return fail("Mitglied nicht gefunden.");
  if (!canManageMember(actor.role, target.role, target.userId === actor.userId)) return fail("Dieses Mitglied darfst du nicht entfernen.");
  getDb().delete(members).where(eq(members.id, memberId)).run();
  return { ok: true };
}
