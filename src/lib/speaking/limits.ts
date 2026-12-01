import type { SpeakingPart } from "@/lib/ielts/tasks";

// Speaking süreleri ve Konuşma görevi (SPEC 4, 9.2, 9.3). Saf, testli.

/** Kayıt başına en uzun süre (saniye); süre dolunca kayıt otomatik durur. */
export const CLIP_LIMIT_SECONDS: Record<SpeakingPart, number> = {
  speaking_part1: 60,
  speaking_part2: 120,
  speaking_part3: 90,
};

/** Bölümdeki soru (kayıt) sayısı. */
export const CLIP_COUNT: Record<SpeakingPart, number> = {
  speaking_part1: 4,
  speaking_part2: 1,
  speaking_part3: 4,
};

/** Part 2 hazırlık süresi (saniye). */
export const PART2_PREP_SECONDS = 60;

/** 4/3/2 turları (saniye). */
export const ROUNDS_432 = [240, 180, 120] as const;

/** Bir kaydın sunucuya kabul edilen en uzun süresi: sınır + birkaç saniye pay (kayıt durması gecikebilir). */
export function maxClipSeconds(limit: number): number {
  return limit + 5;
}

/** Transkript üst sınırı (karakter, kayıt başına). */
export const TRANSCRIPT_MAX = 4_000;

/** Part 2 not alanı üst sınırı (karakter). */
export const NOTES_MAX = 1_000;

/**
 * Konuşma görevi (SPEC 4, 9.2): günün konuşma saniyeleri toplanır; 120 saniyeye ulaşınca tamamlanır.
 * XP (30) yalnızca görev bugün İLK kez tamamlandığında verilir.
 */
export function speakingTaskProgress(
  prev: { done: boolean; count: number } | undefined,
  addSeconds: number,
  requiredSeconds: number,
): { done: boolean; count: number; firstDone: boolean } {
  const before = prev ?? { done: false, count: 0 };
  const count = before.count + Math.max(0, Math.round(addSeconds));
  const done = before.done || count >= requiredSeconds;
  return { done, count, firstDone: done && !before.done };
}
