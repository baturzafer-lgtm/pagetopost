import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { hashPassword, verifyPassword } from "./passwords";

const { users } = schema;

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

export function findUserByEmail(email: string) {
  return getDb().select().from(users).where(eq(users.email, normalizeEmail(email))).get();
}

export function findUserById(id: string) {
  return getDb().select().from(users).where(eq(users.id, id)).get();
}

export class EmailTakenError extends Error {}

export async function registerUser(input: { email: string; name: string; password: string }) {
  const email = normalizeEmail(input.email);
  if (findUserByEmail(email)) throw new EmailTakenError();
  const user = {
    id: crypto.randomUUID(),
    email,
    name: input.name.trim(),
    passwordHash: await hashPassword(input.password),
    createdAt: new Date().toISOString(),
  };
  getDb().insert(users).values(user).run();
  return user;
}

export async function authenticate(email: string, password: string) {
  const user = findUserByEmail(email);
  if (!user?.passwordHash) {
    // Zeitverhalten angleichen, damit unbekannte Adressen nicht erkennbar sind.
    await verifyPassword(password, "scrypt$00$00");
    return null;
  }
  return (await verifyPassword(password, user.passwordHash)) ? user : null;
}

/** OAuth-Anmeldung: bestehenden Nutzer per verifizierter E-Mail verknüpfen oder neu anlegen. */
export function upsertOAuthUser(input: { email: string; name?: string | null }) {
  const existing = findUserByEmail(input.email);
  if (existing) return existing;
  const email = normalizeEmail(input.email);
  const user = {
    id: crypto.randomUUID(),
    email,
    name: input.name?.trim() || email.split("@")[0],
    passwordHash: null,
    createdAt: new Date().toISOString(),
  };
  getDb().insert(users).values(user).run();
  return user;
}
