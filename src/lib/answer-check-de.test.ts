import { describe, expect, it } from "vitest";
import { checkGermanAnswer, foldGerman } from "./answer-check";

// Almanca cevap kontrolü (docs/DE_SPEC.md 7).

describe("foldGerman", () => {
  it("ä/ö/ü/ß katlanır, iki taraf da aynı biçime iner", () => {
    expect(foldGerman("Straße")).toBe(foldGerman("Strasse"));
    expect(foldGerman("Müller")).toBe(foldGerman("Mueller"));
    expect(foldGerman("schön")).toBe("schoen");
    expect(foldGerman("  Häuser! ")).toBe("haeuser");
  });
});

describe("checkGermanAnswer: isim", () => {
  const haus = { noun: true, articles: ["das"], requireArticle: true };

  it("artikel + doğru isim doğru", () => {
    expect(checkGermanAnswer("das Haus", ["Haus"], haus)).toEqual({ result: "correct" });
    expect(checkGermanAnswer("Das Haus", ["Haus"], haus)).toEqual({ result: "correct" });
  });

  it("artikel zorunluyken eksik artikel yanlış", () => {
    expect(checkGermanAnswer("Haus", ["Haus"], haus)).toMatchObject({ result: "wrong", warning: "article_missing", articles: ["das"] });
  });

  it("yanlış artikel yanlış; artikelde yazım toleransı yok", () => {
    expect(checkGermanAnswer("der Haus", ["Haus"], haus)).toMatchObject({ result: "wrong", warning: "article_wrong" });
    // "dass" artikel değildir: kelimenin parçası sayılır, eşleşmez.
    expect(checkGermanAnswer("dass Haus", ["Haus"], haus).result).toBe("wrong");
  });

  it("ayar kapalıyken artikel yazılmazsa sorun değil, yazılırsa denetlenir", () => {
    const optional = { ...haus, requireArticle: false };
    expect(checkGermanAnswer("Haus", ["Haus"], optional)).toEqual({ result: "correct" });
    expect(checkGermanAnswer("die Haus", ["Haus"], optional)).toMatchObject({ result: "wrong", warning: "article_wrong" });
  });

  it("birden çok artikelli isimde hepsi doğru", () => {
    const joghurt = { noun: true, articles: ["der", "das", "die"], requireArticle: true };
    expect(checkGermanAnswer("der Joghurt", ["Joghurt"], joghurt).result).toBe("correct");
    expect(checkGermanAnswer("das Joghurt", ["Joghurt"], joghurt).result).toBe("correct");
  });

  it("isimde küçük harf: neredeyse + büyük harf uyarısı", () => {
    expect(checkGermanAnswer("das haus", ["Haus"], haus)).toEqual({ result: "almost", warning: "capital" });
  });

  it("umlaut yerine ae/oe/ue/ss kabul", () => {
    expect(checkGermanAnswer("die Strasse", ["Straße"], { noun: true, articles: ["die"], requireArticle: true }).result).toBe("correct");
    expect(checkGermanAnswer("die Kueche", ["Küche"], { noun: true, articles: ["die"], requireArticle: true }).result).toBe("correct");
  });

  it("5+ harfte tek harf hatası neredeyse; kısa kelimede yanlış", () => {
    expect(checkGermanAnswer("die Schuele", ["Schule"], { noun: true, articles: ["die"], requireArticle: true })).toEqual({
      result: "almost",
      warning: "spelling",
    });
    expect(checkGermanAnswer("das Hans", ["Haus"], haus).result).toBe("wrong");
  });
});

describe("checkGermanAnswer: isim olmayan", () => {
  it("fiilde büyük harf sorun değil; artikel ayrıştırılmaz", () => {
    expect(checkGermanAnswer("Gehen", ["gehen"], { noun: false })).toEqual({ result: "correct" });
    expect(checkGermanAnswer("der", ["der"], { noun: false })).toEqual({ result: "correct" });
  });

  it("birden çok kabul edilen biçim (ayrılabilen fiil)", () => {
    expect(checkGermanAnswer("rufe an", ["rufe an", "anrufe"], { noun: false }).result).toBe("correct");
    expect(checkGermanAnswer("anrufe", ["rufe an", "anrufe"], { noun: false }).result).toBe("correct");
  });

  it("boş cevap yanlış", () => {
    expect(checkGermanAnswer("  ", ["gehen"], { noun: false }).result).toBe("wrong");
  });
});

describe("checkGermanAnswer: çoğul (artikel isteğe bağlı 'die')", () => {
  const plural = { noun: true, articles: ["die"], requireArticle: false };
  it("'die' ile ya da onsuz doğru", () => {
    expect(checkGermanAnswer("die Häuser", ["Häuser"], plural).result).toBe("correct");
    expect(checkGermanAnswer("Haeuser", ["Häuser"], plural).result).toBe("correct");
    expect(checkGermanAnswer("der Häuser", ["Häuser"], plural).result).toBe("wrong");
  });
});

describe("checkGermanAnswer: tolerans kapalı (alıştırmalar)", () => {
  it("tek harf farkı yanlış", () => {
    expect(checkGermanAnswer("geht", ["gehst"], { noun: false, tolerance: false }).result).toBe("wrong");
    expect(checkGermanAnswer("geht", ["gehst"], { noun: false }).result).toBe("almost");
    expect(checkGermanAnswer("Tisch", ["Tische"], { noun: true, articles: ["die"], tolerance: false }).result).toBe("wrong");
    expect(checkGermanAnswer("Tisch", ["Tische"], { noun: true, articles: ["die"] }).result).toBe("almost");
  });
});
