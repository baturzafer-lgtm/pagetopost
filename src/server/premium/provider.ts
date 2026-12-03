import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getAdapter } from "../ai";
import type { GenerationResult } from "../ai/types";

/**
 * Platzhalter-Provider der Premium-Leistungen. Liefert Sandbox-Medien (klar „Mock“); später gegen echte,
 * von PageToPost gehostete Modelle austauschbar. Abgerechnet wird der bestätigte Preis, nicht eine Schätzung.
 */
export async function generatePremiumMock(jobId: string, prompt: string): Promise<GenerationResult> {
  const order = getDb().select().from(schema.premiumOrders).where(eq(schema.premiumOrders.jobId, jobId)).get();
  if (!order) throw new Error("Zu diesem Auftrag gibt es keine bestätigte Premium-Bestellung.");
  const sandbox = getAdapter("sandbox");
  const files: GenerationResult["files"] = [];
  if (order.serviceId.startsWith("video")) files.push(...(await sandbox.generateVideo!("", prompt)).files);
  else for (let i = 0; i < order.quantity; i++) files.push(...(await sandbox.generateImage!("", prompt)).files);
  return { files, costCents: order.totalCents };
}
