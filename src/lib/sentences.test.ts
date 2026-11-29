import { describe, expect, it } from "vitest";
import { orderSentenceWords, sentenceInputSchema, sentenceTaskProgress, sentenceXp } from "./sentences";

describe("orderSentenceWords", () => {
  const words = [{ wordId: 1 }, { wordId: 2 }, { wordId: 3 }, { wordId: 4 }];

  it("sınavda yanlış yapılanlar önce, sıra korunur", () => {
    const ordered = orderSentenceWords(words, new Set([3, 2]));
    expect(ordered.map((w) => w.wordId)).toEqual([2, 3, 1, 4]);
    expect(ordered.map((w) => w.struggled)).toEqual([true, true, false, false]);
  });

  it("yanlış yoksa günün sırası", () => {
    expect(orderSentenceWords(words, new Set()).map((w) => w.wordId)).toEqual([1, 2, 3, 4]);
  });
});

describe("sentenceTaskProgress", () => {
  it("zorunlu sayıya ulaşınca tamamlanır", () => {
    expect(sentenceTaskProgress(2, 3)).toEqual({ count: 2, done: false });
    expect(sentenceTaskProgress(3, 3)).toEqual({ count: 3, done: true });
    expect(sentenceTaskProgress(5, 3)).toEqual({ count: 5, done: true });
  });
});

describe("sentenceXp", () => {
  it("cümle başına 15 XP (fazlası da)", () => {
    expect(sentenceXp()).toBe(15);
  });
});

describe("sentenceInputSchema", () => {
  it("boş ve çok uzun cümleyi reddeder, boşlukları kırpar", () => {
    expect(sentenceInputSchema.safeParse({ wordId: 1, text: "   " }).success).toBe(false);
    expect(sentenceInputSchema.safeParse({ wordId: 1, text: "a".repeat(1001) }).success).toBe(false);
    expect(sentenceInputSchema.parse({ wordId: 1, text: "  I run.  " }).text).toBe("I run.");
  });
});
