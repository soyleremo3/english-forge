import { describe, expect, it } from "vitest";
import type { ApMcq } from "./content";
import { filterQuestions, historyByQuestion, mistakes, pickPractice, questionWeight, unitProgress } from "./selection";

const q = (id: string, unit: number, topic: string) => ({ id, unit, topic }) as ApMcq;
const bank = [q("q-1-001", 1, "1.3"), q("q-1-002", 1, "1.15"), q("q-2-001", 2, "2.2"), q("q-2-002", 2, "2.2")];

describe("questionWeight (AP_SPEC 5)", () => {
  it("hiç görülmemiş 2, son yanlış 3, son üç doğru 0,5, diğerleri 1", () => {
    expect(questionWeight(undefined)).toBe(2);
    expect(questionWeight([])).toBe(2);
    expect(questionWeight([false, true, true])).toBe(3);
    expect(questionWeight([true, true, true])).toBe(0.5);
    expect(questionWeight([true, false])).toBe(1);
  });
});

describe("pickPractice", () => {
  it("tekrarsız, istenen sayıda ve aynı tohumla aynı liste", () => {
    const a = pickPractice(bank, new Map(), 3, "s1");
    expect(new Set(a).size).toBe(3);
    expect(pickPractice(bank, new Map(), 3, "s1")).toEqual(a);
  });
  it("bankadan fazlası istenirse hepsi gelir", () => {
    expect(pickPractice(bank, new Map(), 20, "x")).toHaveLength(4);
  });
  it("son cevabı yanlış soru, oturmuş sorudan çok daha sık seçilir", () => {
    const history = new Map([
      ["q-1-001", [false]],
      ["q-1-002", [true, true, true]],
    ]);
    let wrongFirst = 0;
    for (let i = 0; i < 400; i++) if (pickPractice(bank.slice(0, 2), history, 1, `t${i}`)[0] === "q-1-001") wrongFirst++;
    expect(wrongFirst).toBeGreaterThan(300);
  });
  it("filterQuestions ünite ve konuya göre süzer", () => {
    expect(filterQuestions(bank, { unit: 2 }).map((x) => x.id)).toEqual(["q-2-001", "q-2-002"]);
    expect(filterQuestions(bank, { unit: 1, topic: "1.15" }).map((x) => x.id)).toEqual(["q-1-002"]);
  });
});

describe("Yanlışlarım", () => {
  const rows = [
    { question_id: "q-1-001", unit: 1, correct: false, created_at: "2026-12-01T10:00:00Z" },
    { question_id: "q-1-001", unit: 1, correct: true, created_at: "2026-12-03T10:00:00Z" },
    { question_id: "q-1-002", unit: 1, correct: false, created_at: "2026-12-02T10:00:00Z" },
    { question_id: "q-2-001", unit: 2, correct: false, created_at: "2026-12-04T10:00:00Z" },
    { question_id: "q-2-001", unit: 2, correct: false, created_at: "2026-11-30T10:00:00Z" },
  ];
  it("son cevabı yanlış olanlar en yeni önce; sonradan doğru yapılan düşer", () => {
    expect(mistakes(rows).map((m) => m.questionId)).toEqual(["q-2-001", "q-1-002"]);
    expect(mistakes(rows)[0].wrongCount).toBe(2);
  });
  it("ünite filtresi", () => {
    expect(mistakes(rows, 1).map((m) => m.questionId)).toEqual(["q-1-002"]);
  });
  it("historyByQuestion en yeniden eskiye", () => {
    expect(historyByQuestion(rows).get("q-1-001")).toEqual([true, false]);
  });
  it("unitProgress: görülen farklı soru ve son doğruluk", () => {
    expect(unitProgress(bank, rows, 1)).toEqual({ total: 2, seen: 2, recentAccuracy: 1 / 3 });
    expect(unitProgress(bank, [], 2)).toEqual({ total: 2, seen: 0, recentAccuracy: null });
  });
});
