import { readAsset } from "@/server/jobs";
import { verifyMediaToken } from "@/server/public-media";

export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const claim = verifyMediaToken(token);
  if (!claim) return new Response("Nicht gefunden", { status: 404 });
  const file = await readAsset(claim.workspaceId, claim.assetId);
  if (!file) return new Response("Nicht gefunden", { status: 404 });
  return new Response(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.mime,
      "Content-Length": String(file.data.length),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
