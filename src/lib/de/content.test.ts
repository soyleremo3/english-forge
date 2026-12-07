import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  type DeWord,
  deWordHash,
  DE_VERIFICATION_PATH,
  exampleHasForm,
  loadDeWords,
  wordProblems,
} from "./content";

// Almanca içerik kuralları (docs/DE_SPEC.md 1, 3, 13). Ham Wiktionary verisi gerekmez:
// doğrulama kaydı (verification.json) npm run de:verify ile üretilir; içerik değişip doğrulanmazsa bu test kırılır.

const words = loadDeWords();
const verification = JSON.parse(readFileSync(DE_VERIFICATION_PATH, "utf8")) as {
  sources: Record<string, string>;
  items: Record<string, { hash: string; result: string }>;
};

describe("Almanca kelime bankası", () => {
  it("en az 1000 kelime; lemma tekil; sıra 1..n", () => {
    expect(words.length).toBeGreaterThanOrEqual(1000);
    expect(new Set(words.map((w) => w.lemma)).size).toBe(words.length);
    expect(words.map((w) => w.rank)).toEqual(words.map((_, i) => i + 1));
  });

  it("her kelime şema kurallarına uyuyor (artikel, çoğul, çekim, örnek, kaynak)", () => {
    const problems = words.flatMap((w) => wordProblems(w).map((p) => `${w.lemma}: ${p}`));
    expect(problems).toEqual([]);
  });

  it("seviye tahmini: ilk 600 A1, kalanı A2; hepsi 'tahmini'", () => {
    expect(words.every((w) => w.cefr_estimated)).toBe(true);
    expect(words.filter((w) => w.cefr === "A1").length).toBe(Math.min(600, words.length));
    expect(words.slice(600).every((w) => w.cefr === "A2")).toBe(true);
  });

  it("Türkçe anlam: 1–3 tane; Claude çevirisi işaretli kelimede CLAUDE-TR kaynağı var", () => {
    for (const w of words) {
      expect(w.tr_meanings.length).toBeGreaterThanOrEqual(1);
      expect(w.tr_meanings.length).toBeLessThanOrEqual(3);
      if (w.tr_meanings.some((m) => m.origin === "claude")) expect(w.source_ids).toContain("CLAUDE-TR");
    }
  });

  it("temel türler bankada: isim, fiil ve sıfat var; yalnız çoğul olanlar dışında isimlerin hepsinde artikel var", () => {
    const nouns = words.filter((w) => w.pos === "noun");
    expect(nouns.length).toBeGreaterThan(300);
    expect(words.filter((w) => w.pos === "verb").length).toBeGreaterThan(150);
    expect(words.filter((w) => w.pos === "adjective").length).toBeGreaterThan(50);
    expect(nouns.every((n) => n.plural_only || (n.genders?.length ?? 0) > 0)).toBe(true);
    // Yalnız çoğul isimler (die Eltern, die Leute) ayrıca işaretli ve sayıca az.
    const pluralOnly = nouns.filter((n) => n.plural_only).map((n) => n.lemma);
    expect(pluralOnly).toContain("Eltern");
    expect(pluralOnly.length).toBeLessThan(10);
  });
});

describe("Doğrulama kaydı (verification.json)", () => {
  it("kaynak hash'leri kayıtlı", () => {
    expect(Object.keys(verification.sources).sort()).toEqual(["FREQ-OS2018", "KAIKKI-DE", "KAIKKI-EN-DE"]);
  });

  it("her kelime güncel içerik özetiyle 'pass'", () => {
    const stale = words.filter((w) => verification.items[w.lemma]?.result !== "pass" || verification.items[w.lemma]?.hash !== deWordHash(w));
    expect(stale.map((w) => w.lemma), "npm run de:verify çalıştırın").toEqual([]);
  });

  it("kayıtta bankada olmayan kelime yok", () => {
    const lemmas = new Set(words.map((w) => w.lemma));
    expect(Object.keys(verification.items).filter((l) => !lemmas.has(l))).toEqual([]);
  });

  it("dilbilgisi alanı değişirse özet değişir (elle düzeltme yakalanır)", () => {
    const noun = words.find((w) => w.pos === "noun") as DeWord;
    const changed: DeWord = { ...noun, genders: noun.genders?.[0] === "m" ? ["f"] : ["m"] };
    expect(deWordHash(changed)).not.toBe(deWordHash(noun));
  });
});

describe("exampleHasForm", () => {
  const base: DeWord = {
    lemma: "aufstehen",
    pos: "verb",
    present: { ich: ["stehe auf"], du: ["stehst auf"], er: ["steht auf"], wir: ["stehen auf"], ihr: ["steht auf"], sie: ["stehen auf"] },
    preterite: ["stand auf"],
    participle: ["aufgestanden"],
    aux: ["sein"],
    tr_meanings: [{ text: "kalkmak", origin: "wiktionary" }],
    example_de: "Ich stehe jeden Tag um sieben Uhr auf.",
    example_tr: "Her gün yedide kalkarım.",
    cefr: "A1",
    cefr_estimated: true,
    rank: 1,
    topic: null,
    forms: ["aufstehen", "aufgestanden"],
    source_ids: ["KAIKKI-EN-DE", "KAIKKI-DE", "CLAUDE-EX"],
  };
  it("ayrılabilen fiilin ayrık biçimini tanır", () => {
    expect(exampleHasForm(base)).toBe(true);
  });
  it("biçim yoksa yanlış", () => {
    expect(exampleHasForm({ ...base, example_de: "Ich gehe nach Hause." })).toBe(false);
  });
  it("büyük/küçük harf duyarsız", () => {
    expect(exampleHasForm({ ...base, example_de: "Aufgestanden bin ich früh." })).toBe(true);
  });
});
