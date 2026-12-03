"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser, requireWorkspace } from "@/server/session";
import { acceptInvite, changeMemberRole, createInvite, removeMember, revokeInvite } from "@/server/workspaces";
import type { FormState } from "./auth";

export interface InviteState extends FormState {
  ok?: boolean;
}

export async function inviteAction(_: InviteState, formData: FormData): Promise<InviteState> {
  const { user, workspace, role } = await requireWorkspace();
  const res = createInvite(role, workspace.id, user.id, String(formData.get("email") ?? ""), String(formData.get("role") ?? ""));
  if (!res.ok) return { error: res.error };
  revalidatePath("/team");
  return { ok: true };
}

export async function revokeInviteAction(inviteId: string) {
  const { workspace, role } = await requireWorkspace();
  revokeInvite(role, workspace.id, inviteId);
  revalidatePath("/team");
}

export async function changeRoleAction(memberId: string, formData: FormData) {
  const { user, workspace, role } = await requireWorkspace();
  const res = changeMemberRole({ role, userId: user.id }, workspace.id, memberId, String(formData.get("role") ?? ""));
  if (!res.ok) redirect(`/team?fehler=${encodeURIComponent(res.error)}`);
  revalidatePath("/team");
}

export async function removeMemberAction(memberId: string) {
  const { user, workspace, role } = await requireWorkspace();
  const res = removeMember({ role, userId: user.id }, workspace.id, memberId);
  if (!res.ok) redirect(`/team?fehler=${encodeURIComponent(res.error)}`);
  revalidatePath("/team");
}

export async function acceptInviteAction(token: string) {
  const user = await requireUser();
  const res = acceptInvite(user.id, token);
  if (!res.ok) redirect(`/einladung/${encodeURIComponent(token)}?fehler=${encodeURIComponent(res.error)}`);
  redirect("/dashboard");
}
