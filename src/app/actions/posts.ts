"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { parseViennaLocal } from "@/lib/format";
import { approvePost, createPost, publishNow, rejectPost, removePost, retryPost, runPost, schedulePost, submitForReview, unschedulePost } from "@/server/posts";
import { requireWorkspace } from "@/server/session";
import { isSocialPlatform } from "@/server/social/index";

const back = (params: Record<string, string> = {}) => `/pipeline${Object.keys(params).length ? `?${new URLSearchParams(params)}` : ""}`;

export async function createPostAction(formData: FormData): Promise<void> {
  const { user, workspace, role } = await requireWorkspace();
  const platform = String(formData.get("platform") ?? "");
  if (!isSocialPlatform(platform)) redirect(back({ fehler: "Bitte wähle einen Kanal." }));
  const res = createPost(
    { userId: user.id, role, workspaceId: workspace.id },
    { platform, caption: String(formData.get("caption") ?? ""), suggestionId: String(formData.get("suggestionId") ?? "") || null, mediaAssetId: String(formData.get("mediaAssetId") ?? "") || null },
  );
  revalidatePath("/pipeline");
  redirect(res.ok ? back({ ok: "Entwurf angelegt." }) : back({ fehler: res.error }));
}

export async function postOpAction(formData: FormData): Promise<void> {
  const { user, workspace, role } = await requireWorkspace();
  const actor = { userId: user.id, role, workspaceId: workspace.id };
  const op = String(formData.get("op") ?? "");
  const id = String(formData.get("id") ?? "");
  let error: string | null = null;
  let note = "";

  switch (op) {
    case "submit": { const r = submitForReview(actor, id); if (!r.ok) error = r.error; else note = "Zur Freigabe gesendet."; break; }
    case "approve": { const r = approvePost(actor, id); if (!r.ok) error = r.error; else note = "Freigegeben."; break; }
    case "reject": { const r = rejectPost(actor, id); if (!r.ok) error = r.error; else note = "Zurück in den Entwurf gesetzt."; break; }
    case "unschedule": { const r = unschedulePost(actor, id); if (!r.ok) error = r.error; else note = "Planung aufgehoben."; break; }
    case "schedule": {
      const when = parseViennaLocal(String(formData.get("when") ?? ""));
      if (!when) { error = "Bitte wähle Datum und Uhrzeit."; break; }
      const r = schedulePost(actor, id, when);
      if (!r.ok) error = r.error; else note = "Geplant.";
      break;
    }
    case "approve_publish": {
      const a = approvePost(actor, id);
      if (!a.ok) { error = a.error; break; }
      const r = publishNow(actor, id);
      if (!r.ok) { error = `Freigegeben, aber noch nicht gesendet: ${r.error}`; break; }
      after(() => runPost(id));
      note = "Freigegeben. Wird gesendet…";
      break;
    }
    case "publish": case "retry": {
      const r = op === "publish" ? publishNow(actor, id) : retryPost(actor, id);
      if (!r.ok) { error = r.error; break; }
      after(() => runPost(id));
      note = "Wird gesendet…";
      break;
    }
    case "remove": {
      const r = await removePost(actor, id);
      if (!r.ok) error = r.error; else note = r.value.deleted ? "Gelöscht." : "Bei der Plattform entfernt.";
      break;
    }
    default: error = "Unbekannte Aktion.";
  }
  revalidatePath("/pipeline");
  revalidatePath("/dashboard");
  redirect(error ? back({ fehler: error }) : back({ ok: note }));
}
