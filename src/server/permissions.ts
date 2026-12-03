import type { Role } from "@/lib/types";

const rank: Record<Role, number> = { viewer: 0, editor: 1, admin: 2, owner: 3 };

export const isAtLeast = (role: Role, min: Role) => rank[role] >= rank[min];

/** Redaktion und höher dürfen Quellen importieren und Vorschläge bearbeiten. */
export const canEditContent = (role: Role) => isAtLeast(role, "editor");

export const canManageTeam = (role: Role) => isAtLeast(role, "admin");

export const canEditWorkspace = (role: Role) => isAtLeast(role, "admin");

/** Rollen, die `actor` einladen bzw. vergeben darf. Inhaber:in wird nie vergeben. */
export function assignableRoles(actor: Role): Exclude<Role, "owner">[] {
  if (actor === "owner") return ["admin", "editor", "viewer"];
  if (actor === "admin") return ["admin", "editor", "viewer"];
  return [];
}

/** Darf `actor` Rolle/Mitgliedschaft von `target` ändern oder entfernen? */
export function canManageMember(actor: Role, target: Role, isSelf: boolean): boolean {
  if (isSelf || target === "owner") return false;
  if (actor === "owner") return true;
  if (actor === "admin") return target !== "admin";
  return false;
}
