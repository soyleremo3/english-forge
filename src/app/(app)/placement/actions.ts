"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/current-user";
import { markPlacementDone, savePlacementChoices } from "@/lib/placement-server";

const ids = z.array(z.number().int().positive()).max(200);
const saveSchema = z.object({ known: ids, unknown: ids, finish: z.boolean() });

export type PlacementSaveResult = { ok: boolean };

/** Bir sayfanın seçimlerini kaydeder; finish ise seviye tespiti bitmiş sayılır. */
export async function savePlacementAction(input: z.infer<typeof saveSchema>): Promise<PlacementSaveResult> {
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return { ok: false };
  const { supabase, userId, now } = await requireUser();
  try {
    await savePlacementChoices(supabase, userId, parsed.data);
    if (parsed.data.finish) await markPlacementDone(supabase, userId, now);
  } catch {
    return { ok: false };
  }
  revalidatePath("/");
  return { ok: true };
}

/** Bugün ekranındaki davet kartı: "Şimdilik geç". Ayarlar'dan yine açılabilir. */
export async function skipPlacementAction(): Promise<void> {
  const { supabase, userId, now } = await requireUser();
  await markPlacementDone(supabase, userId, now);
  redirect("/");
}
