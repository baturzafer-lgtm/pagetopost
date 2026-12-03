"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { billingConfig, isPlanMonths } from "@/server/billing/plans";
import { createCheckoutSession, createPortalSession } from "@/server/billing/stripe";
import { activateDevSubscription, cancelDevSubscription, getSubscription } from "@/server/billing/subscription";
import { canEditWorkspace } from "@/server/permissions";
import { requireWorkspace } from "@/server/session";

const back = (params: Record<string, string>) => `/billing?${new URLSearchParams(params)}`;
const appUrl = () => (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

export async function checkoutAction(formData: FormData): Promise<void> {
  const { user, workspace, role } = await requireWorkspace();
  const months = Number(formData.get("months"));
  if (!canEditWorkspace(role)) redirect(back({ fehler: "Nur Inhaber:in und Admins können das Abo verwalten." }));
  if (!isPlanMonths(months)) redirect(back({ fehler: "Bitte wähle eine Laufzeit." }));
  if (!billingConfig().stripeCheckout) redirect(back({ fehler: "Stripe ist nicht eingerichtet." }));
  let url: string;
  try {
    url = await createCheckoutSession({ workspaceId: workspace.id, months, email: user.email, customerId: getSubscription(workspace.id)?.stripeCustomerId, appUrl: appUrl() });
  } catch (e) {
    redirect(back({ fehler: e instanceof Error ? e.message : "Checkout konnte nicht gestartet werden." }));
  }
  redirect(url);
}

export async function portalAction(): Promise<void> {
  const { workspace, role } = await requireWorkspace();
  if (!canEditWorkspace(role)) redirect(back({ fehler: "Nur Inhaber:in und Admins können das Abo verwalten." }));
  const customerId = getSubscription(workspace.id)?.stripeCustomerId;
  if (!customerId || !billingConfig().stripeCheckout) redirect(back({ fehler: "Es gibt noch kein Stripe-Konto für dieses Abo." }));
  let url: string;
  try {
    url = await createPortalSession({ customerId, appUrl: appUrl() });
  } catch (e) {
    redirect(back({ fehler: e instanceof Error ? e.message : "Kundenportal nicht erreichbar." }));
  }
  redirect(url);
}

export async function devActivateAction(formData: FormData): Promise<void> {
  const { workspace, role } = await requireWorkspace();
  const months = Number(formData.get("months"));
  const res = isPlanMonths(months) ? activateDevSubscription(role, workspace.id, months) : ({ ok: false, error: "Bitte wähle eine Laufzeit." } as const);
  revalidatePath("/", "layout");
  redirect(res.ok ? back({ ok: "Test-Abo aktiviert (ohne Zahlung)." }) : back({ fehler: res.error }));
}

export async function devCancelAction(): Promise<void> {
  const { workspace, role } = await requireWorkspace();
  const res = cancelDevSubscription(role, workspace.id);
  revalidatePath("/", "layout");
  redirect(res.ok ? back({ ok: "Test-Abo gekündigt; es läuft bis zum Periodenende." }) : back({ fehler: res.error }));
}
