import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthCard, OAuthButtons } from "@/components/auth-card";
import { LoginForm } from "@/components/auth-forms";
import { getCurrentUser, safeRedirectPath } from "@/server/session";

export const metadata: Metadata = { title: "Anmelden" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ callbackUrl?: string }> }) {
  const callbackUrl = safeRedirectPath((await searchParams).callbackUrl);
  if (await getCurrentUser()) redirect(callbackUrl);
  const registerHref = `/registrieren?callbackUrl=${encodeURIComponent(callbackUrl)}`;
  return (
    <AuthCard
      title="Willkommen zurück"
      subtitle="Melde dich bei deinem Workspace an."
      footer={<>Noch kein Konto? <Link href={registerHref} className="font-medium text-brand-700 hover:underline">Jetzt registrieren</Link></>}
    >
      <LoginForm callbackUrl={callbackUrl} />
      <OAuthButtons callbackUrl={callbackUrl} />
    </AuthCard>
  );
}
