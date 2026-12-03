import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthCard, OAuthButtons } from "@/components/auth-card";
import { RegisterForm } from "@/components/auth-forms";
import { getCurrentUser, safeRedirectPath } from "@/server/session";

export const metadata: Metadata = { title: "Registrieren" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ callbackUrl?: string }> }) {
  const callbackUrl = safeRedirectPath((await searchParams).callbackUrl, "/onboarding");
  if (await getCurrentUser()) redirect(callbackUrl);
  const loginHref = `/login?callbackUrl=${encodeURIComponent(callbackUrl)}`;
  return (
    <AuthCard
      title="Konto erstellen"
      subtitle="Starte mit PageToPost und lege deinen Workspace an."
      footer={<>Schon registriert? <Link href={loginHref} className="font-medium text-brand-700 hover:underline">Anmelden</Link></>}
    >
      <RegisterForm callbackUrl={callbackUrl} />
      <OAuthButtons callbackUrl={callbackUrl} />
    </AuthCard>
  );
}
