import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DE_VERIFICATION_PATH, loadDeWords } from "@/lib/de/content";
import {
  DE_LESSONS,
  filledSentence,
  findLessonItem,
  gradeLessonAnswer,
  type LessonExercise,
  lessonBasisProblems,
  lessonById,
  lessonErrorCategory,
  lessonItemId,
  lessonScore,
  lessonsFileSchema,
} from "@/lib/de/grammar";
import { lessonHash, lessonNeededTokens, tokenKnown } from "@/lib/de/grammar-verify";

// Dilbilgisi dersleri (docs/DE_SPEC.md 15): şema, banka dayanakları ve de:verify kaydı (ham veri gerekmez).

const verification = JSON.parse(readFileSync(DE_VERIFICATION_PATH, "utf8")) as {
  lessons?: Record<string, { hash: string; result: string; problems?: string[] }>;
};

describe("dilbilgisi dersleri: içerik", () => {
  it("dosya şemaya uyar; DE_SPEC 15'teki 18 konu var, kimlikler benzersiz", () => {
    expect(() => lessonsFileSchema.parse(JSON.parse(readFileSync("data/de/grammar.json", "utf8")))).not.toThrow();
    expect(DE_LESSONS).toHaveLength(18);
    expect(new Set(DE_LESSONS.map((l) => l.id)).size).toBe(18);
    // Konular A1'den A2'ye sıralı.
    const levels = DE_LESSONS.map((l) => l.level);
    expect(levels.lastIndexOf("A1")).toBeLessThan(levels.indexOf("A2"));
  });

  it("banka dayanakları kelime bankasıyla uyuşur (çekim, Partizip II, cins, çoğul, yardımcı fiil)", () => {
    const bank = new Map(loadDeWords().map((w) => [w.lemma, w]));
    for (const lesson of DE_LESSONS) expect(lessonBasisProblems(lesson, bank), lesson.id).toEqual([]);
  });

  it("her ders de:verify ile doğrulanmış: kayıt var, sonuç pass, özet eşleşiyor, artık kayıt yok", () => {
    const records = verification.lessons ?? {};
    for (const lesson of DE_LESSONS) {
      const r = records[lesson.id];
      expect(r, `${lesson.id}: doğrulama kaydı yok (npm run de:verify)`).toBeDefined();
      expect(r?.result, `${lesson.id}: ${r?.problems?.join("; ")}`).toBe("pass");
      expect(r?.hash, `${lesson.id}: içerik değişmiş, npm run de:verify`).toBe(lessonHash(lesson));
    }
    expect(Object.keys(records).sort()).toEqual(DE_LESSONS.map((l) => l.id).sort());
  });

  it("tamamlanmış cümle boşluğu doğru cevapla doldurur, Türkçe ipucunu atar", () => {
    const ex = lessonById("possessiv")?.exercises.find((e) => e.id === "1");
    expect(ex && filledSentence(ex)).toBe("Das ist meine Mutter.");
    const choice = lessonById("w-fragen")?.exercises.find((e) => e.id === "1");
    expect(choice && filledSentence(choice)).toBe("Wo wohnst du?");
  });

  it("biçim kontrolü cümle başındaki büyük harfi kabul eder, özel adları atlar", () => {
    expect(tokenKnown("Wohnst", new Set(["wohnst"]))).toBe(true);
    expect(tokenKnown("Wohnstx", new Set(["wohnst"]))).toBe(false);
    const praesens = lessonById("praesens");
    expect(praesens && lessonNeededTokens(praesens)).not.toContain("Anna");
  });
});

describe("dilbilgisi dersleri: cevap kontrolü", () => {
  const fill: LessonExercise = { id: "x", type: "fill", q: "Du ___ viel.", a: ["arbeitest"], tr: "-", why: "-" };
  const noun: LessonExercise = { id: "y", type: "fill", q: "der Apfel → die ___", a: ["Äpfel"], noun: true, tr: "-", why: "-" };
  const choice: LessonExercise = { id: "z", type: "choice", c: ["Wo wohnst du?", "Wo du wohnst?"], a: 0, tr: "-", why: "-" };

  it("boşluk doldurma: doğru, yazım toleransı yok", () => {
    expect(gradeLessonAnswer(fill, " arbeitest ").result).toBe("correct");
    expect(gradeLessonAnswer(fill, "arbeitst").result).toBe("wrong");
    expect(gradeLessonAnswer(fill, "").result).toBe("wrong");
  });

  it("umlaut yazımı (ae/oe/ue) kabul; isimde küçük harf neredeyse", () => {
    expect(gradeLessonAnswer(noun, "Aepfel").result).toBe("correct");
    expect(gradeLessonAnswer(noun, "äpfel")).toMatchObject({ result: "almost", warning: "capital" });
  });

  it("seçmeli: yalnızca doğru şık", () => {
    expect(gradeLessonAnswer(choice, "Wo wohnst du?").result).toBe("correct");
    expect(gradeLessonAnswer(choice, "Wo du wohnst?")).toEqual({ result: "wrong", expected: "Wo wohnst du?" });
  });

  it("soru kimliği gidiş-dönüş; bilinmeyen kimlik null", () => {
    const lesson = DE_LESSONS[0];
    const ex = lesson?.exercises[0];
    if (!lesson || !ex) throw new Error("ders yok");
    expect(findLessonItem(lessonItemId(lesson, ex))).toEqual({ lesson, exercise: ex });
    expect(findLessonItem("yok:1")).toBeNull();
    expect(findLessonItem(`${lesson.id}:99`)).toBeNull();
  });

  it("puan yüzdesi", () => {
    expect(lessonScore(5, 6)).toBe(83);
    expect(lessonScore(0, 0)).toBe(0);
  });
});

describe("dilbilgisi dersleri: hata defteri kategorisi", () => {
  it("konuya göre: söz dizimi, artikel, zaman, edat, uyum; hepsi geçerli kategori", () => {
    const fill = { type: "fill" } as const;
    expect(lessonErrorCategory({ id: "weil-dass" }, fill)).toBe("word order");
    expect(lessonErrorCategory({ id: "akkusativ" }, fill)).toBe("article");
    expect(lessonErrorCategory({ id: "perfekt" }, fill)).toBe("tense");
    expect(lessonErrorCategory({ id: "wechsel" }, fill)).toBe("preposition");
    expect(lessonErrorCategory({ id: "praesens" }, fill)).toBe("agreement");
    expect(lessonErrorCategory({ id: "modal" }, { type: "choice" })).toBe("word order");
    expect(lessonErrorCategory({ id: "modal" }, fill)).toBe("agreement");
  });
});
