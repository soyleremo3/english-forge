import { describe, expect, it } from "vitest";
import {
  capByWeight,
  isHardCandidate,
  lastThreeCorrect,
  seededRng,
  typedIndexes,
  weightedSample,
  wordWeight,
} from "./weighting";

const easy = { wrongRecent: 0, lapses: 0, difficulty: 3, stability: 30, lastThreeCorrect: true };

describe("wordWeight (SPEC 5.11)", () => {
  it("kolay, oturmuş kelime en düşük ağırlıkta (0,5)", () => {
    expect(wordWeight(easy)).toBe(0.5);
  });

  it("yeni ve geçmişi olmayan kart: 1 + kararsız (stability < 7) = 2", () => {
    expect(wordWeight({ wrongRecent: 0, lapses: 0, difficulty: 5, stability: 2, lastThreeCorrect: false })).toBe(2);
  });

  it("formül: yanlışlar (en fazla 3), lapses (en fazla 4), zorluk 5 üstü, kararsızlık", () => {
    expect(wordWeight({ wrongRecent: 1, lapses: 1, difficulty: 7, stability: 10, lastThreeCorrect: false })).toBe(1 + 2 + 1.5 + 1);
    expect(wordWeight({ wrongRecent: 9, lapses: 9, difficulty: 10, stability: 1, lastThreeCorrect: false })).toBe(
      1 + 6 + 6 + 2.5 + 1,
    );
  });

  it("zor kelime kolay kelimeden her zaman daha ağır", () => {
    const hard = { wrongRecent: 2, lapses: 2, difficulty: 8, stability: 3, lastThreeCorrect: false };
    expect(wordWeight(hard)).toBeGreaterThan(wordWeight(easy) * 10);
  });
});

describe("isHardCandidate", () => {
  it("son 14 günde yanlış, lapses ≥ 2 ya da difficulty ≥ 7", () => {
    expect(isHardCandidate({ wrongRecent: 1, lapses: 0, difficulty: 1 })).toBe(true);
    expect(isHardCandidate({ wrongRecent: 0, lapses: 2, difficulty: 1 })).toBe(true);
    expect(isHardCandidate({ wrongRecent: 0, lapses: 0, difficulty: 7 })).toBe(true);
    expect(isHardCandidate({ wrongRecent: 0, lapses: 1, difficulty: 6.9 })).toBe(false);
  });
});

describe("lastThreeCorrect", () => {
  it("en son 3 cevap doğru/neredeyse ise true; 3'ten azsa false", () => {
    expect(lastThreeCorrect(["correct", "almost", "correct", "wrong"])).toBe(true);
    expect(lastThreeCorrect(["correct", "wrong", "correct"])).toBe(false);
    expect(lastThreeCorrect(["correct", "correct"])).toBe(false);
  });
});

describe("seededRng / weightedSample", () => {
  it("aynı tohum aynı diziyi üretir, değerler [0,1)", () => {
    const a = seededRng("x");
    const b = seededRng("x");
    const xs = Array.from({ length: 5 }, () => a());
    expect(Array.from({ length: 5 }, () => b())).toEqual(xs);
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
  });

  it("tekrarsız ve en fazla k öğe; ağırlığı 0 olan seçilmez", () => {
    const out = weightedSample(
      [
        { item: "a", weight: 1 },
        { item: "b", weight: 0 },
        { item: "c", weight: 2 },
      ],
      5,
      seededRng("s"),
    );
    expect(out.sort()).toEqual(["a", "c"]);
  });
});

describe("capByWeight: tekrar sınırı (SPEC 5.5)", () => {
  const cards = [
    { id: 1, due: "2026-12-01", weight: 1 },
    { id: 2, due: "2026-12-02", weight: 5 },
    { id: 3, due: "2026-12-03", weight: 0.5 },
    { id: 4, due: "2026-12-04", weight: 5 },
  ];

  it("sınır aşılmıyorsa vade sırası aynen", () => {
    expect(capByWeight(cards, 10).map((c) => c.id)).toEqual([1, 2, 3, 4]);
  });

  it("sınır aşılınca en ağırlar alınır, eşitlikte eski vade; sonuç vade sırasıyla", () => {
    expect(capByWeight(cards, 2).map((c) => c.id)).toEqual([2, 4]);
    expect(capByWeight(cards, 3).map((c) => c.id)).toEqual([1, 2, 4]);
  });
});

describe("typedIndexes: yazılı soru yeri (SPEC 5.5)", () => {
  it("her N kartlık tam blokta bir tane, blokun en ağırında", () => {
    expect([...typedIndexes([1, 5, 1, 1, 1, 1, 1, 1, 9, 1, 1], 5)]).toEqual([1, 8]);
  });

  it("eşitlikte blokun son kartı (eski 'her N. kart' kuralıyla aynı)", () => {
    expect([...typedIndexes([1, 1, 1, 1, 1, 1, 1, 1, 1, 1], 5)]).toEqual([4, 9]);
  });

  it("eksik son blokta ve N = 0'da yazılı soru yok", () => {
    expect([...typedIndexes([1, 1, 1], 5)]).toEqual([]);
    expect([...typedIndexes([1, 1, 1, 1, 1], 0)]).toEqual([]);
  });
});
