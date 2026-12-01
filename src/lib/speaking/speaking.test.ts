import { describe, expect, it } from "vitest";
import { speakingXp } from "@/lib/gamification";
import { formatBand, speakingTaskBand } from "@/lib/ielts/band";
import {
  bankCard,
  bankPart1,
  buildSpeakingAi,
  joinTranscripts,
  PART1_BANK,
  PART2_BANK,
  part2Prompt,
  part3Prompt,
  promptQuestions,
  speakingPromptSchema,
  speakingResultSchema,
} from "@/lib/ielts/speaking";
import { mockIeltsSpeakingFeedback } from "@/lib/prompts/ielts-speaking-feedback";
import { geminiAudioMime, MAX_AUDIO_REQUEST_BYTES, pickRecorderMime, RECORDER_BITS_PER_SECOND } from "./audio-format";
import { fluencyStats, repetitionRatio, trend, wordsPerMinute } from "./fluency";
import { CLIP_COUNT, CLIP_LIMIT_SECONDS, maxClipSeconds, ROUNDS_432, speakingTaskProgress } from "./limits";
import { attemptsToPrune, LOCAL_AUDIO_KEEP } from "./local-audio";

describe("ses biçimi (SPEC 9.2)", () => {
  it("Chrome webm/opus ve Safari mp4 Gemini'nin kabul ettiği türlere eşlenir", () => {
    expect(geminiAudioMime("audio/webm;codecs=opus")).toBe("audio/webm");
    expect(geminiAudioMime("audio/webm")).toBe("audio/webm");
    expect(geminiAudioMime("video/webm;codecs=opus")).toBe("audio/webm");
    expect(geminiAudioMime("audio/mp4")).toBe("audio/m4a");
    expect(geminiAudioMime("audio/mp4;codecs=mp4a.40.2")).toBe("audio/m4a");
    expect(geminiAudioMime("audio/x-m4a")).toBe("audio/m4a");
    expect(geminiAudioMime("audio/aac")).toBe("audio/aac");
    expect(geminiAudioMime("audio/ogg;codecs=opus")).toBe("audio/ogg");
    expect(geminiAudioMime("audio/x-wav")).toBe("audio/wav");
  });

  it("desteklenmeyen tür reddedilir", () => {
    expect(geminiAudioMime("")).toBeNull();
    expect(geminiAudioMime("image/png")).toBeNull();
    expect(geminiAudioMime("application/octet-stream")).toBeNull();
  });

  it("kayıt türü: webm/opus öncelikli, yoksa Safari mp4; hiçbiri yoksa tarayıcı varsayılanı", () => {
    expect(pickRecorderMime(() => true)).toBe("audio/webm;codecs=opus");
    expect(pickRecorderMime((t) => t.startsWith("audio/mp4"))).toBe("audio/mp4;codecs=mp4a.40.2");
    expect(pickRecorderMime((t) => t === "audio/mp4")).toBe("audio/mp4");
    expect(pickRecorderMime(() => false)).toBe("");
    expect(
      pickRecorderMime(() => {
        throw new Error("bilinmeyen tür");
      }),
    ).toBe("");
  });

  it("9 dakikalık 4/3/2 bile istek sınırının altında kalır", () => {
    const seconds = ROUNDS_432.reduce((a, b) => a + b, 0);
    expect((seconds * RECORDER_BITS_PER_SECOND) / 8).toBeLessThan(MAX_AUDIO_REQUEST_BYTES);
    expect(MAX_AUDIO_REQUEST_BYTES).toBeLessThan(4.5 * 1024 * 1024);
  });
});

describe("akıcılık ölçümleri (SPEC 9.3)", () => {
  it("dakika başına kelime", () => {
    expect(wordsPerMinute("one two three four five six", 60)).toBe(6);
    expect(wordsPerMinute("one two three", 30)).toBe(6);
    expect(wordsPerMinute("one two three", 0)).toBe(0);
    expect(wordsPerMinute("", 60)).toBe(0);
  });

  it("tekrar oranı yalnızca içerik kelimelerinde", () => {
    expect(repetitionRatio("big house big garden big car")).toBeCloseTo(2 / 6);
    // işlev kelimeleri (the, and, I) sayılmaz
    expect(repetitionRatio("I think the robot and the car and I")).toBe(0);
    expect(repetitionRatio("Robot, robot! ROBOT.")).toBeCloseTo(2 / 3);
    expect(repetitionRatio("")).toBe(0);
  });

  it("transkript yoksa ölçüm yok, yalnızca süre", () => {
    expect(fluencyStats({ seconds: 120, transcript: null })).toEqual({ seconds: 120, words: null, wpm: null, repetition: null });
    expect(fluencyStats({ seconds: 60, transcript: "a b c" })).toMatchObject({ words: 3, wpm: 3 });
  });

  it("değişim yönü", () => {
    expect(trend(80, 95)).toBe("up");
    expect(trend(0.3, 0.1)).toBe("down");
    expect(trend(5, 5)).toBe("same");
    expect(trend(null, 5)).toBeNull();
  });
});

describe("süreler ve Konuşma görevi (SPEC 4, 9.2)", () => {
  it("bölüm süreleri ve kayıt sayıları", () => {
    expect(CLIP_LIMIT_SECONDS).toEqual({ speaking_part1: 60, speaking_part2: 120, speaking_part3: 90 });
    expect(CLIP_COUNT).toEqual({ speaking_part1: 4, speaking_part2: 1, speaking_part3: 4 });
    expect(ROUNDS_432).toEqual([240, 180, 120]);
    expect(maxClipSeconds(120)).toBeGreaterThan(120);
  });

  it("günün konuşma saniyeleri toplanır; 120 sn'de tamamlanır, XP yalnızca ilk kez", () => {
    const a = speakingTaskProgress(undefined, 70, 120);
    expect(a).toEqual({ done: false, count: 70, firstDone: false });
    const b = speakingTaskProgress(a, 50, 120);
    expect(b).toEqual({ done: true, count: 120, firstDone: true });
    const c = speakingTaskProgress(b, 30, 120);
    expect(c).toEqual({ done: true, count: 150, firstDone: false });
    expect(speakingXp(b.firstDone)).toBe(30);
    expect(speakingXp(c.firstDone)).toBe(0);
  });
});

describe("Speaking görev bandı (SPEC 9.2: Writing gibi 0,5'e AŞAĞI)", () => {
  it.each([
    [[7, 6.5, 6, 6], 6], // 6,375 → 6,0 (en yakına yuvarlansa 6,5 olurdu)
    [[7, 7, 6.5, 6.5], 6.5], // 6,75 → 6,5
    [[6, 6, 6.5, 6.5], 6], // 6,25 → 6,0
    [[8, 8, 8, 8], 8],
  ])("%j → %d", (criteria, band) => {
    expect(speakingTaskBand(criteria)).toBe(band);
  });

  it("model cevabı işlenir: kriterler 0,5 adıma, görev bandı kodla", () => {
    const raw = mockIeltsSpeakingFeedback({ part: "speaking_part1", questions: ["q1", "q2", "q3", "q4"], clip_seconds: [10, 10, 10, 10] });
    const ai = buildSpeakingAi({ ...raw, criteria: { ...raw.criteria, fluency: { ...raw.criteria.fluency, band: 6.9 } } });
    expect(ai.criteria.fluency.band).toBe(7);
    expect(ai.band).toBe(6);
    expect(formatBand(ai.band)).toBe("6,0");
    expect(raw.transcripts).toHaveLength(4);
  });

  it("uygunsuz içerikte band 0 ve hata yok", () => {
    const raw = mockIeltsSpeakingFeedback({ part: "speaking_part2", questions: ["q"], clip_seconds: [60] });
    const ai = buildSpeakingAi({ ...raw, inappropriate: true });
    expect(ai).toMatchObject({ band: 0, errors: [], inappropriate: true });
  });
});

describe("Speaking soru bankası (SPEC 9.2)", () => {
  it("en az 15 Part 1 seti ve 20 Part 2 kartı; anahtarlar ve konular tekil", () => {
    expect(PART1_BANK.length).toBeGreaterThanOrEqual(15);
    expect(PART2_BANK.length).toBeGreaterThanOrEqual(20);
    const ids = [...PART1_BANK.map((s) => s.id), ...PART2_BANK.map((c) => c.id)];
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(PART2_BANK.map((c) => c.topic)).size).toBe(PART2_BANK.length);
    for (const c of PART2_BANK) {
      expect(c.topic.startsWith("Describe")).toBe(true);
      expect(c.points[c.points.length - 1]).toMatch(/^and explain/);
    }
  });

  it("son kullanılan konular atlanır", () => {
    const first = PART1_BANK[0]!;
    expect(bankPart1([first.topic], () => 0).topic).not.toBe(first.topic);
    const card = PART2_BANK[0]!;
    expect(bankCard([card.topic], () => 0).topic).not.toBe(card.topic);
  });

  it("deneme konusu şeması: Part 2 notları saklanır, Part 3 kartın sorularını kullanır", () => {
    const card = PART2_BANK[3]!;
    const p2 = part2Prompt(card, "bank", "my notes");
    expect(speakingPromptSchema.parse(p2)).toEqual(p2);
    expect(promptQuestions(p2)).toEqual([card.topic]);
    const p3 = part3Prompt(card, "bank");
    expect(promptQuestions(p3)).toEqual(card.part3);
    expect(speakingPromptSchema.safeParse({ ...p2, extra: 1 }).success).toBe(false);
  });

  it("sonuç şeması ve transkript birleştirme", () => {
    const clips = [
      { seconds: 30, transcript: " first " },
      { seconds: 20, transcript: null },
      { seconds: 25, transcript: "third" },
    ];
    expect(joinTranscripts(clips)).toBe("first\n\nthird");
    expect(speakingResultSchema.safeParse({ clips, transcript_source: "browser", ai: null }).success).toBe(true);
  });
});

describe("cihazdaki ses: son 10 deneme (SPEC 9.2)", () => {
  it("en eskiler silinir", () => {
    const rows = Array.from({ length: 12 }, (_v, i) => ({ attemptId: `a${i}`, savedAt: i }));
    expect(LOCAL_AUDIO_KEEP).toBe(10);
    expect(attemptsToPrune(rows).sort()).toEqual(["a0", "a1"]);
    expect(attemptsToPrune(rows.slice(0, 5))).toEqual([]);
  });
});
