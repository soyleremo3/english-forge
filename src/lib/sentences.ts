import { z } from "zod";
import { XP } from "@/lib/xp";

// Cümle kurma (SPEC 5.7). Saf fonksiyonlar; veritabanına dokunmaz.

export const SENTENCE_MAX_LENGTH = 1000;

export const sentenceInputSchema = z.object({
  wordId: z.number().int().positive(),
  text: z.string().trim().min(1).max(SENTENCE_MAX_LENGTH),
});

export type SentenceInput = z.infer<typeof sentenceInputSchema>;

/**
 * Kelime seçicinin sırası: bugün sınavda yanlış yapılan kelimeler önce, sonra günün sırası.
 * Sıralama kararlıdır (aynı gruptaki kelimeler kendi sırasını korur).
 */
export function orderSentenceWords<T extends { wordId: number }>(
  words: readonly T[],
  struggledIds: ReadonlySet<number>,
): (T & { struggled: boolean })[] {
  const tagged = words.map((w) => ({ ...w, struggled: struggledIds.has(w.wordId) }));
  return [...tagged.filter((w) => w.struggled), ...tagged.filter((w) => !w.struggled)];
}

/** Bugün yazılan cümle sayısına göre görev durumu. Zorunlu sayıya ulaşınca tamamlanır. */
export function sentenceTaskProgress(countToday: number, minSentences: number): { count: number; done: boolean } {
  const count = Math.max(0, Math.floor(countToday));
  return { count, done: count >= minSentences };
}

/** Her kaydedilen cümle XP verir; zorunlu sayıdan fazlası da (ek XP). Aşama 2'de yapay zekâ doğru bulursa +5. */
export function sentenceXp(): number {
  return XP.sentence;
}
