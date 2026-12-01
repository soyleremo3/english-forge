import { countWords } from "@/lib/text/word-count";

// 4/3/2 akıcılık ölçümleri (SPEC 9.3): dakika başına kelime ve tekrar eden kelime oranı. Saf, testli.

/**
 * Tekrar oranında sayılmayan işlev kelimeleri (the, and, I…). Konuşmada doğal olarak tekrar ederler;
 * oran yalnızca içerik kelimelerinin tekrarını göstersin.
 */
const FUNCTION_WORDS = new Set(
  (
    "a an the and or but so because if then than that this these those there here it its i me my mine you your yours " +
    "he him his she her hers we us our they them their what which who whom whose when where why how is am are was were " +
    "be been being do does did have has had will would can could should shall may might must not no yes to of in on at " +
    "by for with from about as into like through over after before up down out off very really just also too some any " +
    "all more most much many one ok okay um uh er erm well yeah oh"
  ).split(" "),
);

/** Kelimeleri küçük harfe çevirip noktalamadan arındırır (don't, well-known korunur). */
export function words(transcript: string): string[] {
  return transcript
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
    .filter((w) => /[\p{L}\p{N}]/u.test(w));
}

/** Dakika başına kelime (ortak kelime sayacıyla); süre yoksa 0. Bir ondalık basamak. */
export function wordsPerMinute(transcript: string, seconds: number): number {
  if (!(seconds > 0)) return 0;
  return Math.round((countWords(transcript) / (seconds / 60)) * 10) / 10;
}

/**
 * Tekrar eden kelime oranı (0–1): işlev kelimeleri dışındaki kelimelerde (toplam − benzersiz) / toplam.
 * "big house big garden big car" → içerik kelimeleri big×3, house, garden, car: (6 − 4) / 6 ≈ 0,33.
 */
export function repetitionRatio(transcript: string): number {
  const content = words(transcript).filter((w) => !FUNCTION_WORDS.has(w));
  if (content.length === 0) return 0;
  return (content.length - new Set(content).size) / content.length;
}

export type FluencyRound = { seconds: number; transcript: string | null };

export type FluencyStats = {
  seconds: number;
  /** Transkript yoksa null */
  words: number | null;
  wpm: number | null;
  /** 0–1; transkript yoksa null */
  repetition: number | null;
};

export function fluencyStats(round: FluencyRound): FluencyStats {
  if (round.transcript === null) return { seconds: round.seconds, words: null, wpm: null, repetition: null };
  return {
    seconds: round.seconds,
    words: countWords(round.transcript),
    wpm: wordsPerMinute(round.transcript, round.seconds),
    repetition: repetitionRatio(round.transcript),
  };
}

/** Bir önceki tura göre değişim: "up" | "down" | "same" (ölçüm yoksa null). */
export function trend(prev: number | null, next: number | null): "up" | "down" | "same" | null {
  if (prev === null || next === null) return null;
  if (Math.abs(next - prev) < 1e-9) return "same";
  return next > prev ? "up" : "down";
}
