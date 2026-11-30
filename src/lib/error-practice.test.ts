import { describe, expect, it } from "vitest";
import type { ErrorEntry } from "./error-log";
import {
  buildOwnErrorQuestions,
  checkPracticeAnswer,
  normalizePractice,
  practiceExamples,
  scorePractice,
} from "./error-practice";

const entry = (over: Partial<ErrorEntry>): ErrorEntry => ({
  id: 1,
  source: "sentence",
  original: "a apple",
  corrected: "an apple",
  category: "article",
  ruleTr: "Sesli harften önce an.",
  example: null,
  exampleCorrected: null,
  timesSeen: 1,
  lastSeen: "2026-11-30T10:00:00Z",
  ...over,
});

describe("normalizePractice", () => {
  it("büyük harf, noktalama ve boşluk önemsiz; kesme korunur; article atılmaz", () => {
    expect(normalizePractice("  I DON’T  like it! ")).toBe("i don't like it");
    expect(normalizePractice("The cat.")).toBe("the cat");
  });
});

describe("checkPracticeAnswer", () => {
  const fill = { kind: "fill" as const, answer: "went", accepted: ["have gone"] };
  const fix = { kind: "fix" as const, answer: "She has an apple.", accepted: [] };

  it("birebir (normalize) doğru; kabul listesi de doğru", () => {
    expect(checkPracticeAnswer("Went", fill)).toBe("correct");
    expect(checkPracticeAnswer("have gone.", fill)).toBe("correct");
    expect(checkPracticeAnswer("she has an apple", fix)).toBe("correct");
  });

  it("boşluk doldurmada 5+ harfte tek harf farkı neredeyse", () => {
    expect(checkPracticeAnswer("beautful", { kind: "fill", answer: "beautiful", accepted: [] })).toBe("almost");
    expect(checkPracticeAnswer("wnet", fill)).toBe("wrong");
  });

  it("hata yalnızca büyük harfse soruyu aynen yazmak yanlış", () => {
    const q = { kind: "fix" as const, prompt: "When i woke up, it was raining.", answer: "When I woke up, it was raining.", accepted: [] };
    expect(checkPracticeAnswer("When i woke up, it was raining.", q)).toBe("wrong");
    expect(checkPracticeAnswer("When I woke up it was raining", q)).toBe("correct");
  });

  it("cümlede tek harf farkı (a/an) yanlış: hatanın kendisi", () => {
    expect(checkPracticeAnswer("She has a apple.", fix)).toBe("wrong");
    expect(checkPracticeAnswer("", fix)).toBe("wrong");
  });
});

describe("scorePractice", () => {
  it("itiraz edilen ve neredeyse doğru sayılır", () => {
    expect(
      scorePractice([
        { result: "correct", appealed: false },
        { result: "almost", appealed: false },
        { result: "wrong", appealed: true },
        { result: "wrong", appealed: false },
      ]),
    ).toEqual({ correct: 3, total: 4, percent: 75 });
    expect(scorePractice([])).toEqual({ correct: 0, total: 0, percent: 0 });
  });
});

describe("buildOwnErrorQuestions (yapay zekâ kapalıyken)", () => {
  it("cümle varsa cümleyi, yoksa hatalı parçayı sorar; en çok 8, tekrarsız", () => {
    const entries = [
      entry({ id: 1, example: "I eat a apple.", exampleCorrected: "I eat an apple." }),
      entry({ id: 2, original: "go", corrected: "went", category: "tense", example: "Yesterday I go home.", exampleCorrected: null }),
      entry({ id: 3, original: "in Monday", corrected: "on Monday", category: "preposition" }),
      entry({ id: 4, example: "I eat a apple.", exampleCorrected: "I eat an apple." }),
      ...Array.from({ length: 10 }, (_, i) => entry({ id: 10 + i, original: `wrong ${i}`, corrected: `right ${i}`, category: "other" })),
    ];
    const qs = buildOwnErrorQuestions(entries);
    expect(qs).toHaveLength(8);
    expect(qs[0]).toMatchObject({ kind: "rewrite", prompt: "I eat a apple.", answer: "I eat an apple.", category: "article" });
    // Düzeltilmiş cümle kayıtlı değilse hatalı parça cümlede düzeltilir.
    expect(qs[1]).toMatchObject({ prompt: "Yesterday I go home.", answer: "Yesterday I went home." });
    expect(qs[2]).toMatchObject({ prompt: "in Monday", answer: "on Monday" });
    expect(qs.map((q) => q.id)).toEqual(["1", "2", "3", "4", "5", "6", "7", "8"]);
  });

  it("hata yoksa soru yok", () => {
    expect(buildOwnErrorQuestions([])).toEqual([]);
  });
});

describe("practiceExamples", () => {
  it("seçilen kategorilerden, kategori başına en çok 4 örnek", () => {
    const entries = Array.from({ length: 6 }, (_, i) => entry({ id: i, original: `a x${i}` }));
    expect(practiceExamples(entries, ["article", "tense"])).toHaveLength(4);
  });
});
