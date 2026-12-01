import { describe, expect, it } from "vitest";
import { toSegments } from "@/hooks/use-speech-queue";
import {
  checkGap,
  gradeListening,
  gradeReading,
  listeningIssues,
  listeningQuestions,
  normalizeGap,
  publicListening,
  publicReading,
  readingIssues,
  readingQuestions,
  type ReadingSet,
} from "./practice";
import { bankReading, LISTENING_BANK, READING_BANK } from "./practice-bank";

describe("yerel Reading/Listening bankaları (SPEC 9.4)", () => {
  it("her set kurallara uyuyor", () => {
    expect(READING_BANK.length).toBeGreaterThanOrEqual(3);
    expect(LISTENING_BANK.length).toBeGreaterThanOrEqual(3);
    for (const item of READING_BANK) expect(readingIssues(item.set), item.key).toEqual([]);
    for (const item of LISTENING_BANK) expect(listeningIssues(item.set), item.key).toEqual([]);
  });

  it("son kullanılan başlık atlanır", () => {
    const first = READING_BANK[0]!.set;
    expect(bankReading([first.title], () => 0).title).not.toBe(first.title);
  });
});

describe("içerik doğrulaması", () => {
  const base = READING_BANK[0]!.set;

  it("boşluk cevabı metinde geçmeli ve en fazla iki kelime", () => {
    const bad: ReadingSet = { ...base, gaps: [{ ...base.gaps[0]!, answer: "submarines" }, base.gaps[1]!, base.gaps[2]!] };
    expect(readingIssues(bad).join()).toContain("metinde geçmiyor");
    const long: ReadingSet = { ...base, gaps: [{ ...base.gaps[0]!, answer: "on their balconies" }, base.gaps[1]!, base.gaps[2]!] };
    expect(readingIssues(long).join()).toContain("iki kelime");
  });

  it("başlık eşleştirmede aynı paragraf ya da aynı başlık iki kez olamaz", () => {
    const dup: ReadingSet = {
      ...base,
      headings: { ...base.headings, answers: [base.headings.answers[0]!, base.headings.answers[0]!, base.headings.answers[2]!] },
    };
    const issues = readingIssues(dup).join();
    expect(issues).toContain("paragraf");
    expect(issues).toContain("başlık");
  });

  it("cevaplar istemciye giden sürümde yok", () => {
    const pub = JSON.stringify(publicReading(base));
    expect(pub).not.toContain('"answer"');
    expect(pub).not.toContain("NOT_GIVEN\"");
    const lpub = JSON.stringify(publicListening(LISTENING_BANK[0]!.set));
    expect(lpub).not.toContain('"answer"');
    expect(lpub).not.toContain("alternatives");
  });
});

describe("cevap kontrolü (kodla, SPEC 9.4)", () => {
  it("boşluk: büyük harf, baş/son boşluk ve noktalama önemsiz; yazım birebir", () => {
    expect(checkGap("Balconies", ["balconies"])).toBe(true);
    expect(checkGap("  balconies. ", ["balconies"])).toBe(true);
    expect(checkGap("balconys", ["balconies"])).toBe(false);
    expect(checkGap("the balconies", ["balconies"])).toBe(false);
    expect(checkGap("22", ["twenty-two", "22"])).toBe(true);
    expect(checkGap("wildflower   meadows", ["wildflower meadows"])).toBe(true);
    expect(checkGap("", ["x"])).toBe(false);
    expect(checkGap("one two three", ["one two three"])).toBe(false); // kelime sınırı
    expect(normalizeGap("“Food”")).toBe("food");
  });

  it("Reading: 10 soru (4 TFNG, 3 başlık, 3 boşluk); doğru cevaplar tam puan", () => {
    const set = READING_BANK[0]!.set;
    const qs = readingQuestions(set);
    expect(qs.map((q) => q.kind)).toEqual(["tfng", "tfng", "tfng", "tfng", "heading", "heading", "heading", "gap", "gap", "gap"]);
    const answers = [
      ...set.tfng.map((q) => q.answer),
      ...set.headings.answers.map((a) => String(a.heading)),
      ...set.gaps.map((g) => g.answer.toUpperCase()),
    ];
    expect(gradeReading(set, answers)).toMatchObject({ correct: 10, total: 10 });
    const wrong = [...answers];
    wrong[0] = wrong[0] === "TRUE" ? "FALSE" : "TRUE";
    wrong[9] = "";
    const r = gradeReading(set, wrong);
    expect(r.correct).toBe(8);
    expect(r.results[0]).toBe(false);
    expect(r.results[9]).toBe(false);
  });

  it("Listening: 8 soru (4 seçmeli, 4 boşluk); eksik cevap yanlış sayılır", () => {
    const set = LISTENING_BANK[0]!.set;
    expect(listeningQuestions(set)).toHaveLength(8);
    const answers = [...set.mcq.map((q) => String(q.answer)), ...set.gaps.map((g) => g.answer)];
    expect(gradeListening(set, answers)).toMatchObject({ correct: 8, total: 8 });
    expect(gradeListening(set, answers.slice(0, 4))).toMatchObject({ correct: 4, total: 8 });
  });
});

describe("Listening sesli okuma kuyruğu", () => {
  it("satırlar cümlelere bölünür, konuşmacı korunur", () => {
    const segs = toSegments([
      { speaker: "A", text: "Hello there. How are you?" },
      { speaker: "B", text: "Fine, thanks!" },
    ]);
    expect(segs).toEqual([
      { speaker: "A", text: "Hello there." },
      { speaker: "A", text: "How are you?" },
      { speaker: "B", text: "Fine, thanks!" },
    ]);
  });
});
