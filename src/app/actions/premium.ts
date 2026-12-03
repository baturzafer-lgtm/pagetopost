"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { runJob } from "@/server/jobs";
import { startPremiumOrder } from "@/server/premium/orders";
import { requireWorkspace } from "@/server/session";
import type { FormState } from "./auth";

export type PremiumFormState = FormState & { started?: boolean; totalCents?: number };

/** Startet einen Premium-Auftrag. Nur der aktive Klick auf „Kostenpflichtig beauftragen“ sendet `acknowledged=true`. */
export async function startPremiumAction(_: PremiumFormState, formData: FormData): Promise<PremiumFormState> {
  const { user, workspace, role } = await requireWorkspace();
  const res = startPremiumOrder(
    { userId: user.id, role, workspaceId: workspace.id },
    {
      serviceId: String(formData.get("serviceId") ?? ""),
      quantity: Number(formData.get("quantity")),
      suggestionId: String(formData.get("suggestionId") ?? "") || null,
      prompt: String(formData.get("prompt") ?? ""),
      acknowledged: formData.get("acknowledged") === "true",
      confirmedTotalCents: Number(formData.get("confirmedTotalCents")),
    },
  );
  if (!res.ok) return { error: res.error };
  const { jobId, totalCents } = res.value;
  after(() => runJob(jobId));
  for (const p of ["/medien", "/ki-keys", "/billing", "/dashboard"]) revalidatePath(p);
  return { started: true, totalCents };
}
