import { reviewedToday } from "@/lib/fsrs";
import { seededRng, weightedSample } from "@/lib/study/weighting";

// Günlük test (SPEC 5.4, 5.11). Saf fonksiyonlar.

/** Zor kelimelerden en fazla kaç tanesi teste eklenir. */
export const DAILY_TEST_MAX_EXTRA = 8;

export type WeightedCandidate = { wordId: number; weight: number };

/**
 * Testin kelimeleri: bugünün bütün yeni kelimeleri + zor kelime adaylarından (bugünküler hariç) en fazla 8 tanesi,
 * ağırlıkla orantılı olasılıkla ve tekrarsız. Tohum (kullanıcı + tarih) aynıysa liste aynıdır.
 */
export function selectDailyTestWords(
  todayWordIds: readonly number[],
  candidates: readonly WeightedCandidate[],
  seed: string,
  maxExtra: number = DAILY_TEST_MAX_EXTRA,
): number[] {
  const today = new Set(todayWordIds);
  const seen = new Set<number>();
  const pool = candidates.filter((c) => {
    if (today.has(c.wordId) || seen.has(c.wordId)) return false;
    seen.add(c.wordId);
    return true;
  });
  const extra = weightedSample(
    pool.map((c) => ({ item: c.wordId, weight: c.weight })),
    maxExtra,
    seededRng(seed),
  );
  return [...todayWordIds, ...extra];
}

/**
 * Günlük testteki cevabın FSRS'e etkisi (SPEC 5.4, günün ilk cevabı kuralı):
 * - doğru → FSRS değişmez,
 * - "Çok kolay" denmiş (known) ya da kartı olmayan kelime → değişmez,
 * - bugün zaten FSRS'e işlenmiş kelime (grup sınavı ya da tekrar) → değişmez,
 * - aksi halde yanlış → Again.
 */
export function dailyTestFsrsEffect(
  input: { passed: boolean; status: string; due: string | null; lastReview: string | null },
  now: Date,
): "again" | "none" {
  if (input.passed) return "none";
  if (input.status !== "learning" && input.status !== "review") return "none";
  if (!input.due) return "none";
  if (reviewedToday(input.lastReview, now)) return "none";
  return "again";
}
