import { describe, expect, it } from "vitest";
import { buildKnownSet, computeCoverage, coveragePercent, SUITABLE_COVERAGE, tokenize } from "./coverage";
import { guessLemma, isKnownWord, normalizeWord, stemCandidates } from "./stem";
import { sentenceAt, wordAt } from "./text";
import { hasPendingMinute, IDLE_LIMIT_MS, interact, markReported, MINUTE_MS, setVisible, startTimer, tick } from "./timer";

describe("stem (SPEC 8.1)", () => {
  const known = new Set(["run", "city", "go", "like", "stop", "make", "happy", "big", "child", "box", "walk", "do", "will"]);

  it("düzenli ekler köke iner", () => {
    for (const w of ["running", "cities", "liked", "stopped", "making", "happier", "bigger", "boxes", "walks", "walked"]) {
      expect(isKnownWord(w, known), w).toBe(true);
    }
  });

  it("düzensiz biçimler ve kısaltmalar", () => {
    expect(isKnownWord("went", known)).toBe(true);
    expect(isKnownWord("children", known)).toBe(true);
    expect(isKnownWord("don't", known)).toBe(true);
    expect(isKnownWord("won't", known)).toBe(true);
    expect(normalizeWord("John’s")).toBe("john");
  });

  it("ilk aday her zaman kelimenin kendisi; bilinmeyen kelime bilinmez", () => {
    expect(stemCandidates("Running")[0]).toBe("running");
    expect(isKnownWord("elephant", known)).toBe(false);
  });

  it("guessLemma: bilinen eşleşme önce, yoksa düzensiz biçim ya da kelime", () => {
    expect(guessLemma("cities", known)).toBe("city");
    expect(guessLemma("went")).toBe("go");
    expect(guessLemma("Elephants")).toBe("elephants");
  });
});

describe("coverage (SPEC 8.1)", () => {
  it("sayılar ve noktalama token değil", () => {
    expect(tokenize("In 1865, Alice ran -- fast!")).toEqual(["In", "Alice", "ran", "fast"]);
  });

  it("özel adlar sayılmaz, cümle başı büyük harf sayılır", () => {
    const known = buildKnownSet([{ lemma: "the" }, { lemma: "cat" }, { lemma: "run" }, { lemma: "to" }]);
    const res = computeCoverage("The cat ran to Alice. the cat runs.", known);
    // Alice özel ad (hiç küçük harfle geçmiyor) → sayılmaz. Toplam 7 token, hepsi bilinen.
    expect(res.tokens).toBe(7);
    expect(res.coverage).toBe(1);
  });

  it("sıklık ağırlıklı oran", () => {
    const known = buildKnownSet([{ lemma: "a" }, { lemma: "dog" }]);
    const res = computeCoverage("a dog a dog a dog a cat", known);
    expect(res.known).toBe(7);
    expect(res.tokens).toBe(8);
    expect(coveragePercent(res.coverage)).toBe(87);
  });

  it("alternatifler bilinen sayılır, çok kelimeli alternatif atlanır", () => {
    const set = buildKnownSet([{ lemma: "big", alternatives: ["large", "huge one"] }]);
    expect(set.has("large")).toBe(true);
    expect(set.has("huge one")).toBe(false);
  });

  it("boş metin 0, uygunluk eşiği %95", () => {
    expect(computeCoverage("", new Set()).coverage).toBe(0);
    expect(SUITABLE_COVERAGE).toBe(0.95);
  });
});

describe("text: dokunulan kelime ve cümle", () => {
  const text = "Alice was tired. She didn't like the rabbit's hole! “Why?” she asked.";

  it("kelime sınırları, kesme işareti kelimenin parçası", () => {
    expect(wordAt(text, 2)?.word).toBe("Alice");
    expect(wordAt(text, text.indexOf("didn't") + 3)?.word).toBe("didn't");
    expect(wordAt(text, text.indexOf("rabbit's"))?.word).toBe("rabbit's");
    expect(wordAt(text, text.indexOf(".") + 1)).toBeNull();
  });

  it("kelimenin hemen sonrasına dokunma da kelimeyi bulur", () => {
    expect(wordAt("cat.", 3)?.word).toBe("cat");
  });

  it("cümle", () => {
    expect(sentenceAt(text, text.indexOf("rabbit"))).toBe("She didn't like the rabbit's hole!");
    expect(sentenceAt(text, 1)).toBe("Alice was tired.");
  });

  it("çok uzun cümle kısaltılır", () => {
    const long = `${"word ".repeat(200)}end.`;
    expect(sentenceAt(long, 500, 100).length).toBeLessThanOrEqual(100);
  });
});

describe("okuma zamanlayıcısı (SPEC 8.1)", () => {
  const t0 = 1_000_000;

  const run = (start: ReturnType<typeof startTimer>, from: number, to: number, step = 1000) => {
    let t = start;
    for (let now = from + step; now <= to; now += step) t = tick(t, now);
    return t;
  };

  it("görünür ve etkileşim varken sayar", () => {
    const t = run(startTimer(t0), t0, t0 + 30_000);
    expect(t.activeMs).toBe(30_000);
  });

  it("son etkileşimden 60 sn sonra durur", () => {
    const t = run(startTimer(t0), t0, t0 + 5 * 60_000);
    expect(t.activeMs).toBe(IDLE_LIMIT_MS);
  });

  it("etkileşim sayacı sürdürür; bir dakikada bildirim bekler", () => {
    let t = startTimer(t0);
    for (let s = 1; s <= 70; s++) {
      t = tick(t, t0 + s * 1000);
      if (s % 30 === 0) t = interact(t, t0 + s * 1000);
    }
    expect(t.activeMs).toBe(70_000);
    expect(hasPendingMinute(t)).toBe(true);
    t = markReported(t);
    expect(hasPendingMinute(t)).toBe(false);
    expect(t.activeMs).toBeGreaterThanOrEqual(MINUTE_MS);
  });

  it("sekme gizliyken sayılmaz, uyku sırasındaki büyük aralık sayılmaz", () => {
    let t = setVisible(startTimer(t0), false, t0);
    t = run(t, t0, t0 + 20_000);
    expect(t.activeMs).toBe(0);
    t = setVisible(t, true, t0 + 20_000);
    t = tick(t, t0 + 20_000 + 50_000);
    expect(t.activeMs).toBe(5_000);
  });
});
