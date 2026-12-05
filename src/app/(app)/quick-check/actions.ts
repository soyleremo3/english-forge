"use server";

import { z } from "zod";
import { requireUser } from "@/lib/auth/current-user";
import { loadQuickCheckWords, type QuickCheckWord, saveQuickCheck, snoozeQuickCheck } from "@/lib/quick-check-server";
import { QUICK_CHECK, type QuickCheckOutcome } from "@/lib/study/too-easy";

const saveSchema = z.object({
  shown: z.array(z.number().int().positive()).min(1).max(QUICK_CHECK.size),
  known: z.array(z.number().int().positive()).max(QUICK_CHECK.size),
});

export type QuickCheckSaveResult =
  | ({ ok: true; known: number; total: number; nextWords: QuickCheckWord[] } & QuickCheckOutcome)
  | { ok: false };

/** Hızlı kontrol turunu kaydeder (SPEC 5.2a); "20 kelime daha?" için sıradaki listeyi de döner. */
export async function saveQuickCheckAction(input: z.infer<typeof saveSchema>): Promise<QuickCheckSaveResult> {
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return { ok: false };
  const { supabase, userId, now } = await requireUser();
  try {
    const res = await saveQuickCheck(supabase, userId, now, parsed.data);
    const nextWords = res.next === "more" ? await loadQuickCheckWords(supabase) : [];
    return { ok: true, ...res, nextWords };
  } catch {
    return { ok: false };
  }
}

/** "Şimdi değil": öneri 3 gün çıkmaz. */
export async function snoozeQuickCheckAction(): Promise<{ ok: boolean }> {
  const { supabase, userId, now } = await requireUser();
  try {
    await snoozeQuickCheck(supabase, userId, now);
    return { ok: true };
  } catch {
    return { ok: false };
  }
}
