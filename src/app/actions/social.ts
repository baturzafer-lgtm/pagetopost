"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireWorkspace } from "@/server/session";
import { beginConnect, connectSandbox, disconnect, listAccounts } from "@/server/social";
import { isSocialPlatform, PLATFORMS } from "@/server/social/index";

const back = (params: Record<string, string>) => `/social?${new URLSearchParams(params).toString()}`;

export async function connectSocialAction(platform: string): Promise<void> {
  const { user, workspace, role } = await requireWorkspace();
  if (!isSocialPlatform(platform)) redirect(back({ fehler: "Unbekannte Plattform." }));
  const res = beginConnect({ userId: user.id, role, workspaceId: workspace.id }, platform);
  if (!res.ok) redirect(back({ fehler: res.error }));
  redirect(res.value.url);
}

export async function connectMockAction(platform: string): Promise<void> {
  const { workspace, role } = await requireWorkspace();
  if (!isSocialPlatform(platform)) return;
  const res = connectSandbox(role, workspace.id, platform);
  revalidatePath("/social");
  if (!res.ok) redirect(back({ fehler: res.error }));
}

export async function disconnectSocialAction(platform: string): Promise<void> {
  const { workspace, role } = await requireWorkspace();
  if (!isSocialPlatform(platform)) return;
  disconnect(role, workspace.id, platform);
  revalidatePath("/social");
}

export async function connectAllMocksAction(): Promise<void> {
  const { workspace, role } = await requireWorkspace();
  const have = new Set(listAccounts(workspace.id).map((a) => a.platform));
  for (const platform of PLATFORMS.filter((p) => !have.has(p))) {
    const res = connectSandbox(role, workspace.id, platform);
    if (!res.ok) redirect(back({ fehler: res.error }));
  }
  revalidatePath("/social");
  redirect(back({ verbunden: "Alle Test-Kanäle" }));
}
