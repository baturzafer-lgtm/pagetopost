import type { PlanMonths, SubscriptionPlan } from "@/lib/types";

export const PLAN_MONTHS: PlanMonths[] = [1, 3, 6, 12];

/** Platzhalterpreise pro Monat in Cent; per Env `PLAN_PRICE_<Monate>_CENTS` überschreibbar. */
const DEFAULT_PRICE_PER_MONTH: Record<PlanMonths, number> = { 1: 2900, 3: 2500, 6: 2200, 12: 1900 };
const LABEL: Record<PlanMonths, string> = { 1: "Monatlich", 3: "3 Monate", 6: "6 Monate", 12: "12 Monate" };

const envInt = (name: string): number | null => {
  const raw = process.env[name];
  if (!raw) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
};

export const isPlanMonths = (v: unknown): v is PlanMonths => v === 1 || v === 3 || v === 6 || v === 12;

export function getPlans(): SubscriptionPlan[] {
  const monthly = envInt("PLAN_PRICE_1_CENTS") ?? DEFAULT_PRICE_PER_MONTH[1];
  return PLAN_MONTHS.map((months) => {
    const perMonth = envInt(`PLAN_PRICE_${months}_CENTS`) ?? DEFAULT_PRICE_PER_MONTH[months];
    const saving = Math.round((1 - perMonth / monthly) * 100);
    return {
      id: `plan_${months}`,
      months,
      label: LABEL[months],
      pricePerMonthCents: perMonth,
      totalCents: perMonth * months,
      highlights: [months === 1 ? "Jederzeit kündbar" : saving > 0 ? `Rund ${saving} % sparen` : "Feste Laufzeit", months === 12 ? "Bester Preis" : "Alle Kernfunktionen"],
      recommended: months === 6,
    };
  });
}

export const getPlan = (months: PlanMonths) => getPlans().find((p) => p.months === months)!;

export const stripePriceId = (months: PlanMonths): string | null => process.env[`STRIPE_PRICE_${months}`] || null;

export function monthsForStripePrice(priceId: string | undefined | null): PlanMonths | null {
  if (!priceId) return null;
  return PLAN_MONTHS.find((m) => stripePriceId(m) === priceId) ?? null;
}

export interface BillingConfig {
  stripeCheckout: boolean;
  stripeWebhook: boolean;
  /** „Test-Abo aktivieren“ ohne Zahlung: nur ohne Stripe-Keys und nie in Produktion, außer ausdrücklich per Env. */
  devMode: boolean;
  trialDays: number;
}

export function billingConfig(): BillingConfig {
  const stripeCheckout = !!process.env.STRIPE_SECRET_KEY && PLAN_MONTHS.every((m) => !!stripePriceId(m));
  const devAllowed = process.env.NODE_ENV !== "production" || process.env.BILLING_DEV_MODE === "true";
  return {
    stripeCheckout,
    stripeWebhook: !!process.env.STRIPE_WEBHOOK_SECRET,
    devMode: !stripeCheckout && devAllowed,
    trialDays: envInt("TRIAL_DAYS") ?? 14,
  };
}
