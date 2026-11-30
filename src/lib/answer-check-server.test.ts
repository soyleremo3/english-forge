import { describe, expect, it, vi } from "vitest";
import type { StudyWord } from "@/lib/new-words";
import { fakeSupabase } from "@/test/fake-supabase";

const words: StudyWord[] = [
  {
    wordId: 1,
    userWordId: 11,
    lemma: "happy",
    pos: "adjective",
    tr_meanings: ["mutlu"],
    en_alternatives: [],
    custom_tr: [],
    accepted_answers_en: [],
    accepted_answers_tr: ["sevinçli"],
    en_definition: null,
    example_en: null,
    example_tr: null,
  },
];

vi.mock("@/lib/new-words", () => ({ loadStudyWords: async () => words }));
vi.mock("@/lib/dev/ai-mock", () => ({ getAiMockMode: async () => "ok" }));

const { checkUnsureAnswers } = await import("./answer-check-server");
const now = new Date("2026-11-30T12:00:00Z");

describe("checkUnsureAnswers", () => {
  it("tek istek: kabul edilen cevap doğru yönün kabul listesine yazılır", async () => {
    const db = fakeSupabase();
    const res = await checkUnsureAnswers(db.client, "u1", now, true, [
      { wordId: 1, direction: "en_tr", answer: "neşeli dogru" },
      { wordId: 1, direction: "tr_en", answer: "glad" },
    ]);
    expect(res).toEqual({
      ok: true,
      verdicts: [
        { wordId: 1, direction: "en_tr", accepted: true, note: "Sahte kontrol: kabul edildi." },
        { wordId: 1, direction: "tr_en", accepted: false, note: "Sahte kontrol: kabul edilmedi." },
      ],
    });
    expect(db.inserts.filter((i) => i.table === "ai_usage")).toHaveLength(1);
    expect(db.updates).toEqual([
      { table: "user_words", values: { accepted_answers_en: [], accepted_answers_tr: ["sevinçli", "neşeli dogru"] } },
    ]);
  });

  it("artık eşleşen cevap ve bilinmeyen kelime yapay zekâya gitmez", async () => {
    const db = fakeSupabase();
    const res = await checkUnsureAnswers(db.client, "u1", now, true, [
      { wordId: 1, direction: "en_tr", answer: "Sevinçli" },
      { wordId: 999, direction: "en_tr", answer: "dogru" },
    ]);
    expect(res).toEqual({ ok: true, verdicts: [{ wordId: 1, direction: "en_tr", accepted: true, note: "" }] });
    expect(db.inserts).toEqual([]);
  });

  it("aynı cevap iki kez sorulmaz; yapay zekâ kapalıysa 'disabled'", async () => {
    const db = fakeSupabase();
    await checkUnsureAnswers(db.client, "u1", now, true, [
      { wordId: 1, direction: "en_tr", answer: "Neşeli" },
      { wordId: 1, direction: "en_tr", answer: "neşeli." },
    ]);
    expect(db.inserts.filter((i) => i.table === "ai_usage")).toHaveLength(1);
    const off = await checkUnsureAnswers(fakeSupabase().client, "u1", now, false, [
      { wordId: 1, direction: "en_tr", answer: "neşeli" },
    ]);
    expect(off).toEqual({ ok: false, reason: "disabled" });
  });
});
