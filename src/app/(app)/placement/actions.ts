"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/current-user";
import { completePlacement, recordPlacementPage, savePlacementChoices } from "@/lib/placement-server";

const ids = z.array(z.number().int().positive()).max(200);
const saveSchema = z.object({
  known: ids,
  unknown: ids,
  /** Kaldığı sayfa olarak yazılacak sayfa (işaretlenen sayfa ya da geçilen sonraki sayfa). */
  page: z.number().int().min(1).max(100),
  /** Yalnızca son sayfada "Bitir". */
  complete: z.boolean(),
});

export type PlacementSaveResult = { ok: boolean };

/**
 * Seviye tespiti otomatik kaydı (SPEC 5.2): değişen işaretler + kaldığı sayfa.
 * Her işaretten kısa süre sonra, sayfa geçişinde ve bitişte çağrılır.
 */
export async function savePlacementAction(input: z.infer<typeof saveSchema>): Promise<PlacementSaveResult> {
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return { ok: false };
  const { supabase, userId, now } = await requireUser();
  try {
    await savePlacementChoices(supabase, userId, parsed.data, now);
    await recordPlacementPage(supabase, userId, parsed.data.page);
    if (parsed.data.complete) await completePlacement(supabase, userId, now);
  } catch {
    return { ok: false };
  }
  revalidatePath("/");
  return { ok: true };
}
