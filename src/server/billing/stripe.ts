import { createHmac, timingSafeEqual } from "node:crypto";
import type { PlanMonths } from "@/lib/types";
import { stripePriceId } from "./plans";

const API = "https://api.stripe.com/v1";
export const SIGNATURE_TOLERANCE_S = 300;

/** Prüft den `Stripe-Signature`-Header (t=…,v1=…) gegen den Rohtext der Anfrage. */
export function verifyStripeSignature(payload: string, header: string | null, secret: string, nowMs = Date.now(), toleranceS = SIGNATURE_TOLERANCE_S): boolean {
  if (!header || !secret) return false;
  let timestamp = "";
  const signatures: string[] = [];
  for (const part of header.split(",")) {
    const [k, v] = part.split("=");
    if (k === "t") timestamp = v ?? "";
    if (k === "v1" && v) signatures.push(v);
  }
  const t = Number(timestamp);
  if (!timestamp || !Number.isFinite(t) || signatures.length === 0) return false;
  if (Math.abs(nowMs / 1000 - t) > toleranceS) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(`${timestamp}.${payload}`).digest("hex"));
  return signatures.some((s) => {
    const given = Buffer.from(s);
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}

/** Erzeugt einen gültigen Header; für Tests und lokale Webhook-Simulation. */
export const signStripePayload = (payload: string, secret: string, nowMs = Date.now()) => {
  const t = Math.floor(nowMs / 1000);
  return `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex")}`;
};

const body = (data: Record<string, string | undefined>) =>
  new URLSearchParams(Object.entries(data).filter((e): e is [string, string] => e[1] !== undefined)).toString();

async function stripePost<T>(path: string, data: Record<string, string | undefined>, f: typeof fetch): Promise<T> {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("Stripe ist nicht eingerichtet.");
  const res = await f(`${API}${path}`, { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/x-www-form-urlencoded" }, body: body(data), signal: AbortSignal.timeout(20_000) });
  const json = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!res.ok) throw new Error(`Stripe: ${(json.error?.message ?? `HTTP ${res.status}`).replaceAll(key, "[…]").slice(0, 200)}`);
  return json;
}

export async function createCheckoutSession(
  p: { workspaceId: string; months: PlanMonths; email?: string; customerId?: string | null; appUrl: string },
  f: typeof fetch = fetch,
): Promise<string> {
  const price = stripePriceId(p.months);
  if (!price) throw new Error("Für diese Laufzeit ist keine Stripe-Preis-ID hinterlegt.");
  const res = await stripePost<{ url?: string }>("/checkout/sessions", {
    mode: "subscription",
    "line_items[0][price]": price,
    "line_items[0][quantity]": "1",
    success_url: `${p.appUrl}/billing?checkout=success`,
    cancel_url: `${p.appUrl}/billing?checkout=cancel`,
    client_reference_id: p.workspaceId,
    "metadata[workspaceId]": p.workspaceId,
    "metadata[planMonths]": String(p.months),
    "subscription_data[metadata][workspaceId]": p.workspaceId,
    "subscription_data[metadata][planMonths]": String(p.months),
    ...(p.customerId ? { customer: p.customerId } : { customer_email: p.email }),
    allow_promotion_codes: "true",
  }, f);
  if (!res.url) throw new Error("Stripe hat keine Checkout-Adresse geliefert.");
  return res.url;
}

export async function createPortalSession(p: { customerId: string; appUrl: string }, f: typeof fetch = fetch): Promise<string> {
  const res = await stripePost<{ url?: string }>("/billing_portal/sessions", { customer: p.customerId, return_url: `${p.appUrl}/billing` }, f);
  if (!res.url) throw new Error("Stripe hat keine Portal-Adresse geliefert.");
  return res.url;
}
