import { cache } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getMembership } from "./workspaces";
import { findUserById } from "./users";

export const getCurrentUser = cache(async () => {
  const session = await auth();
  if (!session?.user?.id) return null;
  return findUserById(session.user.id) ?? null;
});

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** Angemeldet + Mitglied eines Workspace. Jede geschützte Seite ruft das selbst auf. */
export async function requireWorkspace() {
  const user = await requireUser();
  const membership = getMembership(user.id);
  if (!membership) redirect("/onboarding");
  return { user, workspace: membership.workspace, role: membership.role, memberId: membership.memberId };
}

/** Nur relative Pfade zulassen (kein Open Redirect). */
export function safeRedirectPath(value: unknown, fallback = "/dashboard"): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return fallback;
  return value;
}
