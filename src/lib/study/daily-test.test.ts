import { describe, expect, it } from "vitest";
import { dailyTestFsrsEffect, selectDailyTestWords } from "./daily-test";

describe("selectDailyTestWords (SPEC 5.4, 5.11)", () => {
  const candidates = Array.from({ length: 20 }, (_, i) => ({ wordId: 100 + i, weight: 1 + (i % 5) }));

  it("bugünün kelimeleri önce ve aynen; en fazla 8 ek kelime, tekrarsız, bugünküler hariç", () => {
    const words = selectDailyTestWords([1, 2, 3], [...candidates, { wordId: 2, weight: 50 }], "u1:2026-12-05");
    expect(words.slice(0, 3)).toEqual([1, 2, 3]);
    const extra = words.slice(3);
    expect(extra).toHaveLength(8);
    expect(new Set(extra).size).toBe(8);
    expect(extra).not.toContain(2);
  });

  it("aynı tohum aynı listeyi, farklı gün farklı listeyi verir", () => {
    const a = selectDailyTestWords([], candidates, "u1:2026-12-05");
    expect(selectDailyTestWords([], candidates, "u1:2026-12-05")).toEqual(a);
    expect(selectDailyTestWords([], candidates, "u1:2026-12-06")).not.toEqual(a);
  });

  it("ağır kelime çok daha sık seçilir", () => {
    const pool = [{ wordId: 1, weight: 10 }, ...Array.from({ length: 30 }, (_, i) => ({ wordId: 10 + i, weight: 0.5 }))];
    let heavy = 0;
    for (let d = 0; d < 200; d++) if (selectDailyTestWords([], pool, `s${d}`, 1).includes(1)) heavy++;
    // Beklenen olasılık 10 / 25 = 0,4; hafif bir kelimeninki 0,02.
    expect(heavy).toBeGreaterThan(50);
  });

  it("aday yoksa yalnızca bugünün kelimeleri", () => {
    expect(selectDailyTestWords([1, 2, 3], [], "x")).toEqual([1, 2, 3]);
  });
});

describe("dailyTestFsrsEffect: günün ilk cevabı kuralı (SPEC 5.4)", () => {
  const now = new Date("2026-12-05T12:00:00Z"); // İstanbul 15:00
  const card = { status: "review", due: "2026-12-05T01:00:00Z" };

  it("bugün işlenmemiş karttaki yanlış Again olur", () => {
    expect(dailyTestFsrsEffect({ ...card, passed: false, lastReview: "2026-12-01T10:00:00Z" }, now)).toBe("again");
  });

  it("bugün grup sınavında ya da tekrarda işlenmiş kartta yanlış FSRS'i değiştirmez", () => {
    expect(dailyTestFsrsEffect({ ...card, passed: false, lastReview: "2026-12-05T09:00:00Z" }, now)).toBe("none");
  });

  it("gün sınırı 04:00: dün gece 03:00 (TR) cevabı bugünün sayılmaz", () => {
    // 2026-12-05 00:00Z = TR 03:00 → önceki çalışma günü
    expect(dailyTestFsrsEffect({ ...card, passed: false, lastReview: "2026-12-05T00:00:00Z" }, now)).toBe("again");
  });

  it("doğru cevap, 'Çok kolay' (known) ve kartsız kelime FSRS'i değiştirmez", () => {
    expect(dailyTestFsrsEffect({ ...card, passed: true, lastReview: null }, now)).toBe("none");
    expect(dailyTestFsrsEffect({ ...card, status: "known", passed: false, lastReview: null }, now)).toBe("none");
    expect(dailyTestFsrsEffect({ status: "learning", due: null, passed: false, lastReview: null }, now)).toBe("none");
  });
});
