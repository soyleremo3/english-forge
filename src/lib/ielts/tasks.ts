import { z } from "zod";

// IELTS Writing görevleri (SPEC 9.1): süre, asgari kelime, süre aşımı, Günlük yazı görevi ve XP. Saf fonksiyonlar.

/** ielts_attempts.kind: şimdilik Writing; konuşma ve okuma/dinleme ileride (SPEC 11). */
export const IELTS_KINDS = [
  "writing_task1",
  "writing_task2",
  "speaking_part1",
  "speaking_part2",
  "speaking_part3",
  "reading",
  "listening",
] as const;
export type IeltsKind = (typeof IELTS_KINDS)[number];

export const WRITING_KINDS = ["writing_task1", "writing_task2"] as const;
export type WritingKind = (typeof WRITING_KINDS)[number];
export const writingKindSchema = z.enum(WRITING_KINDS);

/** Adres parçası (/ielts/write/task1) ↔ tür */
export const WRITING_SLUGS = { task1: "writing_task1", task2: "writing_task2" } as const satisfies Record<string, WritingKind>;
export type WritingSlug = keyof typeof WRITING_SLUGS;

export function slugToKind(slug: string): WritingKind | null {
  return Object.hasOwn(WRITING_SLUGS, slug) ? WRITING_SLUGS[slug as WritingSlug] : null;
}

export function kindToSlug(kind: WritingKind): WritingSlug {
  return kind === "writing_task1" ? "task1" : "task2";
}

export const WRITING_TASKS: Record<WritingKind, { minutes: number; minWords: number }> = {
  writing_task1: { minutes: 20, minWords: 150 },
  writing_task2: { minutes: 40, minWords: 250 },
};

/** Yanıt üst sınırı (SPEC 7.1) */
export const IELTS_RESPONSE_MAX = 10_000;
/** Kaydedilen süre üst sınırı (saniye): sayfa günlerce açık kalsa da makul bir değer yazılır. */
export const IELTS_MAX_DURATION_SECONDS = 4 * 60 * 60;

export function timeLimitSeconds(kind: WritingKind): number {
  return WRITING_TASKS[kind].minutes * 60;
}

/** Süre aşımı (saniye); süre dolmadıysa 0. */
export function overtimeSeconds(elapsed: number, limit: number): number {
  return Math.max(0, Math.floor(elapsed) - limit);
}

/** Aşımı dakikaya yukarı yuvarlar: 1 sn aşım = "+1 dk". */
export function overtimeMinutes(overtime: number): number {
  return Math.ceil(Math.max(0, overtime) / 60);
}

/** mm:ss (60 dakikayı geçerse de dakika büyür: 75:03). */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/** Kalan süre (geri sayım); süre dolunca 0. */
export function remainingSeconds(elapsed: number, limit: number): number {
  return Math.max(0, limit - Math.floor(elapsed));
}

/**
 * Günlük yazı görevi (SPEC 4, 9.1): asgari kelime sayısına ulaşan IELTS yazısı görevi tamamlar.
 * XP (30) günlük yazı ile ortaktır: yalnızca görev bugün İLK kez tamamlandığında verilir.
 */
export function ieltsJournalProgress(
  prev: { done: boolean; count: number } | undefined,
  wordCount: number,
  minWords: number,
): { done: boolean; count: number; firstDone: boolean } {
  const before = prev ?? { done: false, count: 0 };
  const reached = wordCount >= minWords;
  const done = before.done || reached;
  return { done, count: before.count + (reached ? 1 : 0), firstDone: done && !before.done };
}
