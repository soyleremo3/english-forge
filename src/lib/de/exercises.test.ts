import { describe, expect, it } from "vitest";
import { seededRng } from "@/lib/study/weighting";
import type { DeStudyWord } from "./word";
import { buildExercise, buildReview, canPractice, DE_EXERCISE_QUESTIONS, encodePerfect, errorCategory, gradeExercise, rebuildItem } from "./exercises";

// Almanca alıştırmaları (docs/DE_SPEC.md 6).

let nextId = 1;
const word = (patch: Partial<DeStudyWord>): DeStudyWord => ({
  wordId: nextId++,
  userWordId: nextId,
  lemma: "Haus",
  pos: "noun",
  genders: ["n"],
  plural: ["Häuser"],
  pluralNone: false,
  pluralOnly: false,
  present: null,
  preterite: null,
  participle: null,
  aux: null,
  meanings: [{ text: "ev", origin: "wiktionary" }],
  exampleDe: "Das Haus ist alt.",
  exampleTr: "Ev eski.",
  cefr: "A1",
  acceptedDe: [],
  acceptedTr: [],
  ...patch,
});

const nouns = ["Haus", "Tisch", "Lampe", "Auto", "Stuhl"].map((lemma, i) =>
  word({ lemma, genders: [(["n", "m", "f", "n", "m"] as const)[i]], plural: [`${lemma}e`] }),
);
const gehen = word({
  lemma: "gehen",
  pos: "verb",
  genders: null,
  plural: null,
  present: { ich: ["gehe"], du: ["gehst"], er: ["geht"], wir: ["gehen"], ihr: ["geht"], sie: ["gehen"] },
  participle: ["gegangen"],
  aux: ["sein"],
});

describe("buildExercise", () => {
  it("10 soru; uygun kelime azsa ikinci turla tamamlanır", () => {
    const items = buildExercise("article", nouns.map((w) => ({ word: w, weight: 1 })), seededRng("x"));
    expect(items).toHaveLength(DE_EXERCISE_QUESTIONS);
    expect(new Set(items.map((i) => i.id)).size).toBe(DE_EXERCISE_QUESTIONS);
    for (let i = 1; i < items.length; i++) expect(items[i].wordId).not.toBe(items[i - 1].wordId);
  });

  it("aynı tohum aynı soruları verir", () => {
    const a = buildExercise("plural", nouns.map((w) => ({ word: w, weight: 1 })), seededRng("s"));
    const b = buildExercise("plural", nouns.map((w) => ({ word: w, weight: 1 })), seededRng("s"));
    expect(a).toEqual(b);
  });

  it("yeterli kelime yoksa boş (artikel için en az 4 isim)", () => {
    expect(canPractice("article", nouns.slice(0, 3))).toBe(false);
    expect(buildExercise("article", nouns.slice(0, 3).map((w) => ({ word: w, weight: 1 })), seededRng("x"))).toEqual([]);
    expect(canPractice("article", nouns)).toBe(true);
  });

  it("çoğulu olmayan ve yalnız çoğul isimler sorulmaz", () => {
    const pool = [...nouns.slice(0, 3), word({ lemma: "Milch", plural: null, pluralNone: true }), word({ lemma: "Eltern", genders: null, plural: null, pluralOnly: true })];
    expect(canPractice("plural", pool)).toBe(false);
  });

  it("çekim: Präsens ve Perfekt sırayla", () => {
    const verbs = [gehen, { ...gehen, wordId: 900 }, { ...gehen, wordId: 901 }];
    const items = buildExercise("conjugation", verbs.map((w) => ({ word: w, weight: 1 })), seededRng("v"));
    expect(items.filter((i) => i.type === "present")).toHaveLength(5);
    expect(items.filter((i) => i.type === "perfect")).toHaveLength(5);
  });
});

describe("gradeExercise", () => {
  it("artikel: yalnızca doğru artikel; birden çok artikelde hepsi", () => {
    const item = { id: "a", wordId: 1, type: "article" as const, lemma: "Joghurt", answers: ["der", "das", "die"] };
    expect(gradeExercise(item, "das").result).toBe("correct");
    const haus = { ...item, lemma: "Haus", answers: ["das"] };
    expect(gradeExercise(haus, "der")).toMatchObject({ result: "wrong", expected: "das" });
  });

  it("çoğul: 'die' isteğe bağlı, umlaut katlanır", () => {
    const item = { id: "p", wordId: 1, type: "plural" as const, lemma: "Haus", article: "das", answers: ["Häuser"] };
    expect(gradeExercise(item, "die Häuser").result).toBe("correct");
    expect(gradeExercise(item, "Haeuser").result).toBe("correct");
    expect(gradeExercise(item, "haeuser")).toMatchObject({ result: "almost", warning: "capital" });
    expect(gradeExercise(item, "Hause")).toMatchObject({ result: "wrong", expected: "die Häuser" });
  });

  it("Präsens: baştaki zamir yok sayılır", () => {
    const item = { id: "c", wordId: 1, type: "present" as const, infinitive: "gehen", person: "du" as const, answers: ["gehst"] };
    expect(gradeExercise(item, "gehst").result).toBe("correct");
    expect(gradeExercise(item, "du gehst").result).toBe("correct");
    expect(gradeExercise(item, "geht").result).toBe("wrong");
  });

  it("Perfekt: yardımcı fiil + Partizip II", () => {
    const item = { id: "f", wordId: 1, type: "perfect" as const, infinitive: "gehen", aux: ["sein" as const], answers: ["gegangen"] };
    expect(gradeExercise(item, encodePerfect("sein", "gegangen")).result).toBe("correct");
    expect(gradeExercise(item, encodePerfect("haben", "gegangen"))).toMatchObject({ result: "wrong", warning: "aux_wrong", expected: "ist gegangen" });
    const both = { ...item, aux: ["haben" as const, "sein" as const] };
    expect(gradeExercise(both, encodePerfect("haben", "gegangen")).result).toBe("correct");
  });

  it("hata kategorisi", () => {
    const art = { id: "a", wordId: 1, type: "article" as const, lemma: "Haus", answers: ["das"] };
    expect(errorCategory(art, gradeExercise(art, "der"))).toBe("article");
    const pl = { id: "p", wordId: 1, type: "plural" as const, lemma: "Haus", article: "das", answers: ["Häuser"] };
    expect(errorCategory(pl, gradeExercise(pl, "Hause"))).toBe("agreement");
  });
});

describe("rebuildItem ve ek tekrar", () => {
  it("kimlikten aynı soru kurulur; cevaplar kelime verisinden", () => {
    const items = buildExercise("conjugation", [gehen, { ...gehen, wordId: 902 }, { ...gehen, wordId: 903 }].map((w) => ({ word: w, weight: 1 })), seededRng("r"));
    for (const item of items) {
      const w = [gehen, { ...gehen, wordId: 902 }, { ...gehen, wordId: 903 }].find((x) => x.wordId === item.wordId);
      expect(w && rebuildItem(item.id, w, true)).toEqual(item);
    }
  });

  it("yanlış kelime ya da bozuk kimlik reddedilir", () => {
    expect(rebuildItem(`article:999:0`, nouns[0], true)).toBeNull();
    expect(rebuildItem(`present:${gehen.wordId}:0:xyz`, gehen, true)).toBeNull();
    expect(rebuildItem(`hack:${gehen.wordId}:0`, gehen, true)).toBeNull();
  });

  it("ek tekrar: Türkçe anlam → artikelli Almanca", () => {
    const [item] = buildReview([{ word: nouns[0], weight: 1 }], seededRng("x"), true);
    expect(item).toMatchObject({ type: "review", meaning: "ev" });
    expect(gradeExercise(item, "das Haus").result).toBe("correct");
    const missing = gradeExercise(item, "Haus");
    expect(missing).toMatchObject({ result: "wrong", warning: "article_missing", expected: "das Haus" });
    expect(errorCategory(item, missing)).toBe("article");
  });
});
