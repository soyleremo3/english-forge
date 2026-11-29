"use server";

import { requireUser } from "@/lib/auth/current-user";
import { sentenceInputSchema } from "@/lib/sentences";
import { type SaveSentenceResult, saveSentence } from "@/lib/sentences-server";

export type SaveSentenceActionResult = { ok: true; result: SaveSentenceResult } | { ok: false };

export async function saveSentenceAction(input: { wordId: number; text: string }): Promise<SaveSentenceActionResult> {
  const parsed = sentenceInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false };
  const { supabase, userId, now } = await requireUser();
  try {
    return { ok: true, result: await saveSentence(supabase, userId, now, parsed.data) };
  } catch {
    return { ok: false };
  }
}
