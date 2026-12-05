import { isPassing } from "@/lib/answer-check";
import { finalResult, type QuizAnswer, type QuizItem } from "@/lib/study/quiz";

// Oturum sonu tekrar (SPEC 5.3, 5.4): grup sınavında ve günlük testte yanlış cevaplanan kelimeler son sorudan
// (ve toplu yapay zekâ kontrolünden) sonra bir kez daha sorulur; yine yanlışsa bir tur daha (en fazla 2 ek tur).
// Ek tur cevapları puana, kayda ve FSRS'e girmez. Saf fonksiyonlar.

export const MAX_RETRY_ROUNDS = 2;

export type QuizRetry = {
  /** 1 ya da 2 */
  round: number;
  items: QuizItem[];
  index: number;
  answers: QuizAnswer[];
};

/** Ana turdan sonra yeniden sorulacaklar: kesin sonucu yanlış olanlar ("Çok kolay" denenler hariç), aynı yönle. */
export function firstRetry(
  items: readonly QuizItem[],
  answers: readonly QuizAnswer[],
  exclude: ReadonlySet<number> = new Set(),
): QuizRetry | null {
  const wrong = items.filter((item, i) => {
    const a = answers[i];
    return a !== undefined && !exclude.has(item.wordId) && !isPassing(finalResult(a));
  });
  return wrong.length === 0 ? null : { round: 1, items: wrong, index: 0, answers: [] };
}

/** Bir ek tur bittiğinde: yine yanlışlar varsa ve tur sınırı dolmadıysa sıradaki tur, yoksa null (sonuç ekranı). */
export function nextRetry(retry: QuizRetry, exclude: ReadonlySet<number> = new Set()): QuizRetry | null {
  if (retry.round >= MAX_RETRY_ROUNDS) return null;
  const wrong = retry.items.filter((item, i) => {
    const a = retry.answers[i];
    return a !== undefined && !exclude.has(item.wordId) && !isPassing(finalResult(a));
  });
  return wrong.length === 0 ? null : { round: retry.round + 1, items: wrong, index: 0, answers: [] };
}
