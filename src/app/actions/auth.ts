"use server";

import { AuthError } from "next-auth";
import { z } from "zod";
import { signIn, signOut } from "@/auth";
import { EmailTakenError, registerUser } from "@/server/users";
import { safeRedirectPath } from "@/server/session";

export interface FormState {
  error?: string;
}

const loginSchema = z.object({ email: z.email("Bitte gib eine gültige E-Mail-Adresse ein."), password: z.string().min(1, "Bitte gib dein Passwort ein.") });
const registerSchema = z.object({
  name: z.string().trim().min(2, "Bitte gib deinen Namen ein.").max(80),
  email: z.email("Bitte gib eine gültige E-Mail-Adresse ein."),
  password: z.string().min(8, "Das Passwort braucht mindestens 8 Zeichen.").max(200),
});

async function credentialsLogin(email: string, password: string, redirectTo: string): Promise<FormState> {
  try {
    await signIn("credentials", { email, password, redirectTo });
  } catch (e) {
    if (e instanceof AuthError) return { error: "E-Mail oder Passwort stimmt nicht." };
    throw e;
  }
  return {};
}

export async function loginAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  return credentialsLogin(parsed.data.email, parsed.data.password, safeRedirectPath(formData.get("callbackUrl")));
}

export async function registerAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = registerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  try {
    await registerUser(parsed.data);
  } catch (e) {
    if (e instanceof EmailTakenError) return { error: "Diese E-Mail-Adresse ist bereits registriert. Bitte melde dich an." };
    throw e;
  }
  return credentialsLogin(parsed.data.email, parsed.data.password, safeRedirectPath(formData.get("callbackUrl"), "/onboarding"));
}

export async function oauthLoginAction(provider: "google" | "apple", callbackUrl: string) {
  await signIn(provider, { redirectTo: safeRedirectPath(callbackUrl) });
}

export async function logoutAction() {
  await signOut({ redirectTo: "/" });
}
