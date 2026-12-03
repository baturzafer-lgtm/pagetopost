import { verifyStripeSignature } from "@/server/billing/stripe";
import { handleStripeEvent, type StripeEvent } from "@/server/billing/webhook";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return new Response("Webhook nicht eingerichtet", { status: 503 });
  const payload = await req.text();
  if (!verifyStripeSignature(payload, req.headers.get("stripe-signature"), secret)) return new Response("Ungültige Signatur", { status: 400 });
  let event: StripeEvent;
  try {
    event = JSON.parse(payload) as StripeEvent;
    if (typeof event.id !== "string" || typeof event.type !== "string" || typeof event.created !== "number" || !event.data?.object) throw new Error();
  } catch {
    return new Response("Ungültiges Event", { status: 400 });
  }
  try {
    const outcome = handleStripeEvent(event);
    return Response.json({ received: true, outcome: outcome.status });
  } catch (e) {
    console.error("Stripe-Webhook fehlgeschlagen:", e instanceof Error ? e.message : e);
    return new Response("Verarbeitung fehlgeschlagen", { status: 500 });
  }
}
