import { getCurrentUser } from "@/server/session";
import { readAsset } from "@/server/jobs";
import { getMembership } from "@/server/workspaces";

export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  const membership = user ? getMembership(user.id) : null;
  if (!membership) return new Response("Nicht angemeldet", { status: 401 });
  const { id } = await params;
  const file = await readAsset(membership.workspace.id, id);
  if (!file) return new Response("Nicht gefunden", { status: 404 });
  return new Response(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.mime,
      "Content-Length": String(file.data.length),
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
