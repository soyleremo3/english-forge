import { z } from "zod";
import { JOURNAL_TASK_MIN_WORDS } from "@/lib/today/tasks";

// Günlük ve serbest yazı (SPEC 7.3). Saf fonksiyonlar; veritabanına dokunmaz.

export const JOURNAL_LIMITS = {
  title: 120,
  body: 10_000,
  /** Bu kelime sayısını geçen yazıya tahmini IELTS bandı verilir (SPEC 7.3). */
  bandMinWords: 150,
  /** Günlük yazı görevi (SPEC 4) */
  taskMinWords: JOURNAL_TASK_MIN_WORDS,
} as const;

/** Taslağın tarayıcıda tutulduğu localStorage anahtarı. */
export const JOURNAL_DRAFT_KEY = "ef-journal-draft-v1";

/**
 * Kelime sayısı: harf ya da rakam içeren, boşlukla ayrılmış parçalar ("don't" 1, "—" 0, "2026" 1).
 * Editördeki sayaç ve sunucudaki kayıt aynı fonksiyonu kullanır.
 */
export function countWords(text: string): number {
  return text.split(/\s+/).filter((t) => /[\p{L}\p{N}]/u.test(t)).length;
}

/** Tahmini band yalnızca 150 kelimeyi geçen yazıya (SPEC 7.3). */
export function wantsBand(wordCount: number): boolean {
  return wordCount > JOURNAL_LIMITS.bandMinWords;
}

export const journalInputSchema = z.object({
  date: z.iso.date(),
  title: z.string().trim().max(JOURNAL_LIMITS.title),
  body: z.string().trim().min(1).max(JOURNAL_LIMITS.body),
  sendToAi: z.boolean(),
});

export type JournalInput = z.infer<typeof journalInputSchema>;

/** FormData'dan yazı girdisi (kontrolsüz form alanları). */
export function parseJournalForm(formData: FormData) {
  return journalInputSchema.safeParse({
    date: String(formData.get("date") ?? ""),
    title: String(formData.get("title") ?? ""),
    body: String(formData.get("body") ?? ""),
    sendToAi: formData.get("send_to_ai") === "on",
  });
}

/** Seçilebilen tarih: en çok bugün (ileri tarih yok), en eski 1 yıl önce. */
export function isAllowedEntryDate(date: string, today: string): boolean {
  if (date > today) return false;
  const min = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;
  return date >= min;
}

/** Bugünkü görev ilerlemesi: kaydedilen yazı sayısı; 50+ kelimelik yazı varsa tamam. */
export function journalTaskProgress(
  prev: { done: boolean; count: number } | undefined,
  wordCount: number,
): { done: boolean; count: number; firstDone: boolean } {
  const before = prev ?? { done: false, count: 0 };
  const done = before.done || wordCount >= JOURNAL_LIMITS.taskMinWords;
  return { done, count: before.count + 1, firstDone: done && !before.done };
}
