import { NextResponse } from "next/server";
import { completeConnect } from "@/server/social";
import { isSocialPlatform } from "@/server/social/index";
import { getCurrentUser } from "@/server/session";
import { getMembership } from "@/server/workspaces";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ platform: string }> }) {
  const { platform } = await params;
  const url = new URL(req.url);
  const base = process.env.APP_URL ?? url.origin;
  const to = (p: Record<string, string>) => NextResponse.redirect(new URL(`/social?${new URLSearchParams(p)}`, base));
  const user = await getCurrentUser();
  const membership = user ? getMembership(user.id) : null;
  if (!user || !membership) return NextResponse.redirect(new URL("/login", base));
  if (!isSocialPlatform(platform)) return to({ fehler: "Unbekannte Plattform." });
  if (url.searchParams.get("error")) return to({ fehler: "Die Verbindung wurde abgebrochen." });
  const res = await completeConnect(
    { userId: user.id, role: membership.role, workspaceId: membership.workspace.id },
    platform,
    url.searchParams.get("state") ?? "",
    url.searchParams.get("code") ?? "",
  );
  return res.ok ? to({ verbunden: platform }) : to({ fehler: res.error });
}
