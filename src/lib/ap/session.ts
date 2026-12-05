import { MAX_RETRY_ROUNDS } from "@/lib/study/quiz-retry";

// Pratik oturumu durum makinesi (docs/AP_SPEC.md 5). Saf; tarayıcıda Zustand + persist ile saklanır.
// Ana turda her sorunun İLK cevabı kaydedilir; ana tur bitince yanlışlar en fazla 2 ek turda yeniden sorulur.
// Ek tur cevapları puana, kayda ve ağırlığa girmez.

export type PracticeSession = {
  attemptId: number;
  /** Ana turun soru kimlikleri (sabit sıra) */
  questionIds: string[];
  /** 0 = ana tur, 1–2 = ek tur */
  round: number;
  /** Bu turun soruları */
  items: string[];
  index: number;
  /** Bu turda verilen cevaplar (items ile aynı sırada) */
  answers: { chosen: number; correct: boolean }[];
  /** Ana turun sonuçları (soru kimliği → doğru mu) */
  main: Record<string, boolean>;
  /** Sonuç ekranı */
  done: boolean;
};

export function startSession(attemptId: number, questionIds: string[]): PracticeSession {
  return { attemptId, questionIds, round: 0, items: [...questionIds], index: 0, answers: [], main: {}, done: false };
}

export function currentQuestion(s: PracticeSession): string | null {
  return s.done ? null : (s.items[s.index] ?? null);
}

/** Şu anki soruya cevap (bir kez). Ana turda main'e yazılır. */
export function answer(s: PracticeSession, chosen: number, correct: boolean): PracticeSession {
  if (s.done || s.answers.length > s.index) return s;
  const id = s.items[s.index];
  const answers = [...s.answers, { chosen, correct }];
  const main = s.round === 0 ? { ...s.main, [id]: correct } : s.main;
  return { ...s, answers, main };
}

/** Sonraki soruya geç; tur bittiyse sıradaki ek tura ya da sonuca. */
export function next(s: PracticeSession): PracticeSession {
  if (s.done || s.answers.length <= s.index) return s;
  if (s.index + 1 < s.items.length) return { ...s, index: s.index + 1 };
  const wrong = s.items.filter((_, i) => !s.answers[i]?.correct);
  if (wrong.length === 0 || s.round >= MAX_RETRY_ROUNDS) return { ...s, done: true };
  return { ...s, round: s.round + 1, items: wrong, index: 0, answers: [] };
}

/** Ana turun puanı. */
export function mainScore(s: PracticeSession): { correct: number; total: number } {
  const values = s.questionIds.map((id) => s.main[id]).filter((v) => v !== undefined);
  return { correct: values.filter(Boolean).length, total: s.questionIds.length };
}

/** Ana tur bitti mi (sunucuya oturum bitişi bildirilebilir). */
export function mainRoundFinished(s: PracticeSession): boolean {
  return s.questionIds.every((id) => s.main[id] !== undefined);
}
