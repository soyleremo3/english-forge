import { describe, expect, it } from "vitest";
import { countWords, isAllowedEntryDate, journalTaskProgress, parseJournalForm, wantsBand } from "./journal";
import { JOURNAL_TOPICS, randomTopic } from "./journal-topics";

describe("countWords", () => {
  it("boşlukla ayrılmış, harf ya da rakam içeren parçaları sayar", () => {
    expect(countWords("")).toBe(0);
    expect(countWords("   ")).toBe(0);
    expect(countWords("I don't like Mondays.")).toBe(4);
    expect(countWords("Hello — world\n\nnew   line 2026")).toBe(5);
    expect(countWords("Çok güzel bir gün")).toBe(4);
  });
});

describe("band ve görev eşikleri (SPEC 7.3)", () => {
  it("tahmini band yalnızca 150 kelimeyi geçen yazıya", () => {
    expect(wantsBand(150)).toBe(false);
    expect(wantsBand(151)).toBe(true);
  });

  it("50+ kelimelik yazı görevi tamamlar; XP yalnızca ilk tamamlamada", () => {
    expect(journalTaskProgress(undefined, 49)).toEqual({ done: false, count: 1, firstDone: false });
    expect(journalTaskProgress({ done: false, count: 1 }, 50)).toEqual({ done: true, count: 2, firstDone: true });
    expect(journalTaskProgress({ done: true, count: 2 }, 200)).toEqual({ done: true, count: 3, firstDone: false });
  });
});

describe("isAllowedEntryDate", () => {
  it("ileri tarih yok, en eski bir yıl önce", () => {
    expect(isAllowedEntryDate("2026-11-30", "2026-11-30")).toBe(true);
    expect(isAllowedEntryDate("2026-12-01", "2026-11-30")).toBe(false);
    expect(isAllowedEntryDate("2025-11-30", "2026-11-30")).toBe(true);
    expect(isAllowedEntryDate("2025-11-29", "2026-11-30")).toBe(false);
  });
});

describe("parseJournalForm", () => {
  const form = (fields: Record<string, string>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(fields)) f.set(k, v);
    return f;
  };

  it("anahtar işaretli değilse metin yapay zekâya gönderilmez", () => {
    const res = parseJournalForm(form({ date: "2026-11-30", title: "", body: "Hello" }));
    expect(res.success && res.data.sendToAi).toBe(false);
    const on = parseJournalForm(form({ date: "2026-11-30", title: "T", body: "Hello", send_to_ai: "on" }));
    expect(on.success && on.data.sendToAi).toBe(true);
  });

  it("boş metin ve geçersiz tarih reddedilir", () => {
    expect(parseJournalForm(form({ date: "2026-11-30", body: "   " })).success).toBe(false);
    expect(parseJournalForm(form({ date: "dün", body: "Hello" })).success).toBe(false);
  });
});

describe("hazır konular", () => {
  it("100 farklı konu", () => {
    expect(JOURNAL_TOPICS).toHaveLength(100);
    expect(new Set(JOURNAL_TOPICS).size).toBe(100);
  });

  it("rastgele konu son gösterilenlerden farklı", () => {
    const first = JOURNAL_TOPICS[0] ?? "";
    expect(randomTopic([first], () => 0)).not.toBe(first);
    expect(randomTopic([], () => 0)).toBe(first);
  });
});
