import { countWords } from "@/lib/journal";

// "Ne öğrendin?" (SPEC 8.2): 2–3 İngilizce cümle. Saf fonksiyonlar.

export const LEARNED_LIMITS = {
  minChars: 10,
  maxChars: 600,
  /** Dinleme görevini tamamlayan en az cümle ve kelime (SPEC 4, 8.2) */
  taskMinSentences: 2,
  taskMinWords: 15,
  titleMax: 300,
} as const;

/** Cümle sayısı: . ! ? ya da satır sonuyla ayrılan, harf içeren parçalar. */
export function countSentences(text: string): number {
  return text
    .split(/[.!?]+|\n+/)
    .map((s) => s.trim())
    .filter((s) => /\p{L}/u.test(s)).length;
}

export type LearnedCheck = { ok: true; text: string; completesTask: boolean } | { ok: false; error: "too_short" | "too_long" };

export function checkLearnedText(raw: string): LearnedCheck {
  const text = raw.trim().replace(/[ \t]+/g, " ");
  if (text.length < LEARNED_LIMITS.minChars) return { ok: false, error: "too_short" };
  if (text.length > LEARNED_LIMITS.maxChars) return { ok: false, error: "too_long" };
  const completesTask =
    countSentences(text) >= LEARNED_LIMITS.taskMinSentences && countWords(text) >= LEARNED_LIMITS.taskMinWords;
  return { ok: true, text, completesTask };
}
