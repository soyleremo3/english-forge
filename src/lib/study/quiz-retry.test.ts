import { describe, expect, it } from "vitest";
import type { QuizAnswer, QuizItem } from "@/lib/study/quiz";
import { firstRetry, MAX_RETRY_ROUNDS, nextRetry } from "./quiz-retry";

const items: QuizItem[] = [
  { wordId: 1, direction: "tr_en" },
  { wordId: 2, direction: "en_tr" },
  { wordId: 3, direction: "tr_en" },
];

const ans = (wordId: number, result: QuizAnswer["result"], appealed = false): QuizAnswer => ({
  wordId,
  direction: items.find((i) => i.wordId === wordId)?.direction ?? "tr_en",
  answer: "x",
  result,
  appealed,
});

describe("oturum sonu tekrar (SPEC 5.3, 5.4)", () => {
  it("yalnızca yanlışlar aynı yönle yeniden sorulur; neredeyse ve itiraz edilen sorulmaz", () => {
    const retry = firstRetry(items, [ans(1, "wrong"), ans(2, "almost"), ans(3, "wrong", true)]);
    expect(retry).toEqual({ round: 1, items: [{ wordId: 1, direction: "tr_en" }], index: 0, answers: [] });
  });

  it("kontrolden sonra hâlâ belirsiz kalan (yanlış sayılan) cevap da sorulur", () => {
    expect(firstRetry(items, [ans(1, "unsure"), ans(2, "correct"), ans(3, "correct")])?.items).toEqual([items[0]]);
  });

  it("yanlış yoksa ek tur yok", () => {
    expect(firstRetry(items, [ans(1, "correct"), ans(2, "correct"), ans(3, "almost")])).toBeNull();
  });

  it("'Çok kolay' denen kelime ek tura girmez", () => {
    expect(firstRetry(items, [ans(1, "wrong"), ans(2, "wrong"), ans(3, "correct")], new Set([1]))?.items).toEqual([items[1]]);
  });

  it("ek turda yine yanlışsa bir tur daha; en fazla 2 ek tur", () => {
    const r1 = firstRetry(items, [ans(1, "wrong"), ans(2, "wrong"), ans(3, "correct")]);
    expect(r1?.items).toHaveLength(2);
    const r2 = nextRetry({ ...r1!, answers: [ans(1, "correct"), ans(2, "wrong")] });
    expect(r2).toEqual({ round: 2, items: [items[1]], index: 0, answers: [] });
    expect(nextRetry({ ...r2!, answers: [ans(2, "wrong")] })).toBeNull();
    expect(MAX_RETRY_ROUNDS).toBe(2);
  });

  it("ek turda hepsi doğruysa biter", () => {
    const r1 = firstRetry(items, [ans(1, "wrong"), ans(2, "correct"), ans(3, "correct")]);
    expect(nextRetry({ ...r1!, answers: [ans(1, "correct")] })).toBeNull();
  });
});
