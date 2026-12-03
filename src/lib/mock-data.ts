import type { Post, SocialAccount, SubscriptionPlan } from "./types";

export const socialAccounts: SocialAccount[] = [];
export const posts: Post[] = [];

export const plans: SubscriptionPlan[] = [
  { id: "plan_1", months: 1, label: "Monatlich", pricePerMonthCents: 2900, totalCents: 2900, highlights: ["Jederzeit kündbar", "Alle Kernfunktionen"] },
  { id: "plan_3", months: 3, label: "3 Monate", pricePerMonthCents: 2500, totalCents: 7500, highlights: ["Rund 14 % sparen", "Alle Kernfunktionen"] },
  { id: "plan_6", months: 6, label: "6 Monate", pricePerMonthCents: 2200, totalCents: 13200, highlights: ["Rund 24 % sparen", "Alle Kernfunktionen"], recommended: true },
  { id: "plan_12", months: 12, label: "12 Monate", pricePerMonthCents: 1900, totalCents: 22800, highlights: ["Rund 34 % sparen", "Bester Preis"] },
];
