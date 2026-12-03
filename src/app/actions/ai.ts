"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { deleteKey, saveKey, testStoredKey } from "@/server/ai-keys";
import { setBudgetCaps } from "@/server/budget";
import { parseEuroToCents } from "@/server/budget-logic";
import { runJob, startJob } from "@/server/jobs";
import { requireWorkspace } from "@/server/session";
import type { FormState } from "./auth";

export type KeyFormState = FormState & { saved?: boolean };

export async function saveKeyAction(_: KeyFormState, formData: FormData): Promise<KeyFormState> {
  const { workspace, role } = await requireWorkspace();
  const res = saveKey(role, workspace.id, String(formData.get("provider") ?? ""), String(formData.get("key") ?? ""));
  if (!res.ok) return { error: res.error };
  revalidatePath("/ki-keys");
  return { saved: true };
}

export async function testKeyAction(provider: string): Promise<void> {
  const { workspace, role } = await requireWorkspace();
  await testStoredKey(role, workspace.id, provider);
  revalidatePath("/ki-keys");
}

export async function deleteKeyAction(provider: string): Promise<void> {
  const { workspace, role } = await requireWorkspace();
  deleteKey(role, workspace.id, provider);
  revalidatePath("/ki-keys");
}

export async function updateBudgetAction(_: KeyFormState, formData: FormData): Promise<KeyFormState> {
  const { workspace, role } = await requireWorkspace();
  const raw = formData.get("scope");
  const scope = raw === "ads" ? "ads" : raw === "premium" ? "premium" : "generation";
  const soft = parseEuroToCents(String(formData.get("soft") ?? ""));
  const hard = parseEuroToCents(String(formData.get("hard") ?? ""));
  if (soft === null || hard === null) return { error: "Bitte gib gültige Euro-Beträge ein, z. B. 20 oder 12,50." };
  const res = setBudgetCaps(role, workspace.id, scope, soft, hard);
  if (!res.ok) return { error: res.error };
  revalidatePath("/", "layout");
  return { saved: true };
}

export type JobFormState = FormState & { started?: boolean; warning?: boolean };

export async function startJobAction(_: JobFormState, formData: FormData): Promise<JobFormState> {
  const { user, workspace, role } = await requireWorkspace();
  const res = startJob(
    { userId: user.id, role, workspaceId: workspace.id },
    {
      suggestionId: String(formData.get("suggestionId") ?? "") || null,
      provider: String(formData.get("provider") ?? ""),
      kind: String(formData.get("kind") ?? ""),
    },
  );
  if (!res.ok) return { error: res.error };
  const jobId = res.value.job.id;
  after(() => runJob(jobId));
  revalidatePath("/medien");
  revalidatePath("/ki-keys");
  revalidatePath("/dashboard");
  return { started: true, warning: res.value.softCapWarning };
}
