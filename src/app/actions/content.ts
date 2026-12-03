"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { canEditContent, canEditWorkspace } from "@/server/permissions";
import { requireUser, requireWorkspace } from "@/server/session";
import { deleteSource, importSource, reimportSource, setSuggestionStatus } from "@/server/sources";
import { createWorkspace, updateWorkspace } from "@/server/workspaces";
import { nameFromUrl } from "@/lib/format";
import type { StyleCriteria } from "@/lib/types";
import type { FormState } from "./auth";

const noteParam = (note: string | null) => (note ? `&hinweis=${note}` : "");

const styleFrom = (fd: FormData): StyleCriteria => ({
  mode: fd.get("styleMode") === "manual" ? "manual" : "auto",
  tonality: String(fd.get("tonality") ?? "").trim(),
  people: String(fd.get("people") ?? "").trim(),
  rooms: String(fd.get("rooms") ?? "").trim(),
});

export async function onboardingAction(_: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = z.object({ workspaceName: z.string().trim().max(80, "Der Name ist zu lang."), url: z.string().trim().min(1, "Bitte gib die Adresse deiner Website ein.") }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const created = createWorkspace(user.id, parsed.data.workspaceName || nameFromUrl(parsed.data.url), styleFrom(formData));
  if (!created.ok) return { error: created.error };
  const imported = await importSource(created.value, parsed.data.url);
  // Der Workspace bleibt bestehen; ein fehlgeschlagener Import wird auf der Quellen-Seite angezeigt.
  redirect(imported.ok ? `/vorschlaege?neu=1${noteParam(imported.value.note)}` : "/quellen");
}

export async function importSourceAction(_: FormState, formData: FormData): Promise<FormState> {
  const { workspace, role } = await requireWorkspace();
  if (!canEditContent(role)) return { error: "Dafür fehlen dir die Rechte." };
  const res = await importSource(workspace, String(formData.get("url") ?? ""));
  revalidatePath("/quellen");
  revalidatePath("/vorschlaege");
  if (!res.ok) return { error: res.error };
  redirect(`/vorschlaege?neu=1&quelle=${res.value.source.id}${noteParam(res.value.note)}`);
}

export async function reimportSourceAction(sourceId: string) {
  const { workspace, role } = await requireWorkspace();
  if (!canEditContent(role)) return;
  await reimportSource(workspace, sourceId);
  revalidatePath("/quellen");
  revalidatePath("/vorschlaege");
}

export async function deleteSourceAction(sourceId: string) {
  const { workspace, role } = await requireWorkspace();
  if (!canEditContent(role)) return;
  deleteSource(workspace.id, sourceId);
  revalidatePath("/quellen");
  revalidatePath("/vorschlaege");
}

export async function setSuggestionStatusAction(id: string, status: "accepted" | "dismissed" | "open") {
  const { workspace, role } = await requireWorkspace();
  if (!canEditContent(role)) return;
  setSuggestionStatus(workspace.id, id, status);
  revalidatePath("/vorschlaege");
}

export async function updateSettingsAction(_: FormState & { saved?: boolean }, formData: FormData): Promise<FormState & { saved?: boolean }> {
  const { workspace, role } = await requireWorkspace();
  if (!canEditWorkspace(role)) return { error: "Nur Inhaber:in und Admins können Einstellungen ändern." };
  const name = String(formData.get("name") ?? "").trim();
  if (name.length < 2) return { error: "Bitte gib dem Workspace einen Namen." };
  updateWorkspace(workspace.id, { name, style: styleFrom(formData) });
  revalidatePath("/", "layout");
  return { saved: true };
}
