import type { ApMcq } from "@/lib/ap/content";
import { seededRng, weightedSample } from "@/lib/study/weighting";

// Pratik soru seçimi ve Yanlışlarım (docs/AP_SPEC.md 5). Saf fonksiyonlar.

export const PRACTICE_LENGTHS = [10, 15, 20] as const;
export type PracticeLength = (typeof PRACTICE_LENGTHS)[number];
/** Yanlışlardan pratik en fazla bu kadar soru */
export const MISTAKES_MAX = 20;
/** Bugün görevi için en az soru (AP_SPEC 8) */
export const AP_TASK_MIN_QUESTIONS = 10;

/** Bir sorunun cevap geçmişi (yalnızca ilk cevaplar), en yeniden eskiye. */
export type AnswerHistory = readonly boolean[];

/**
 * Soru ağırlığı (AP_SPEC 5): hiç cevaplanmamış 2, son cevabı yanlış 3, son 3 cevabı doğru 0,5, diğerleri 1.
 */
export function questionWeight(history: AnswerHistory | undefined): number {
  if (!history || history.length === 0) return 2;
  if (!history[0]) return 3;
  if (history.length >= 3 && history.slice(0, 3).every(Boolean)) return 0.5;
  return 1;
}

export type PracticeFilter = { unit?: number | null; topic?: string | null };

export function filterQuestions(questions: readonly ApMcq[], filter: PracticeFilter): ApMcq[] {
  return questions.filter(
    (q) => (filter.unit == null || q.unit === filter.unit) && (filter.topic == null || q.topic === filter.topic),
  );
}

/** Ağırlıklı, tohumlu ve tekrarsız seçim; aynı oturumda bir soru iki kez gelmez. */
export function pickPractice(
  questions: readonly ApMcq[],
  history: ReadonlyMap<string, AnswerHistory>,
  count: number,
  seed: string,
): string[] {
  const items = questions.map((q) => ({ item: q.id, weight: questionWeight(history.get(q.id)) }));
  return weightedSample(items, count, seededRng(seed));
}

export type AnswerRow = { question_id: string; unit: number; correct: boolean; created_at: string };

/** Cevap satırlarından soru başına geçmiş (en yeniden eskiye). */
export function historyByQuestion(rows: readonly AnswerRow[]): Map<string, boolean[]> {
  const sorted = [...rows].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const map = new Map<string, boolean[]>();
  for (const r of sorted) {
    const list = map.get(r.question_id) ?? [];
    list.push(r.correct);
    map.set(r.question_id, list);
  }
  return map;
}

export type Mistake = { questionId: string; unit: number; lastAt: string; wrongCount: number };

/**
 * Yanlışlarım (AP_SPEC 5): son ilk cevabı yanlış olan sorular, en yeni önce. Sonradan doğru cevaplanan düşer.
 * unit verilirse yalnızca o ünite.
 */
export function mistakes(rows: readonly AnswerRow[], unit: number | null = null): Mistake[] {
  const sorted = [...rows].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const latest = new Map<string, AnswerRow>();
  const wrong = new Map<string, number>();
  for (const r of sorted) {
    if (!latest.has(r.question_id)) latest.set(r.question_id, r);
    if (!r.correct) wrong.set(r.question_id, (wrong.get(r.question_id) ?? 0) + 1);
  }
  return [...latest.values()]
    .filter((r) => !r.correct && (unit === null || r.unit === unit))
    .map((r) => ({ questionId: r.question_id, unit: r.unit, lastAt: r.created_at, wrongCount: wrong.get(r.question_id) ?? 1 }));
}

/** Ünite ilerlemesi: bankadaki soru sayısı, en az bir kez cevaplanan farklı soru, son 20 cevaptaki doğruluk. */
export function unitProgress(
  questions: readonly ApMcq[],
  rows: readonly AnswerRow[],
  unit: number,
): { total: number; seen: number; recentAccuracy: number | null } {
  const ids = new Set(questions.filter((q) => q.unit === unit).map((q) => q.id));
  const unitRows = rows.filter((r) => ids.has(r.question_id)).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const seen = new Set(unitRows.map((r) => r.question_id)).size;
  const recent = unitRows.slice(0, 20);
  const recentAccuracy = recent.length ? recent.filter((r) => r.correct).length / recent.length : null;
  return { total: ids.size, seen, recentAccuracy };
}
