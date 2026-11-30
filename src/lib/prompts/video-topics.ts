import { z } from "zod";
import { AGE_APPROPRIATE_RULE, DATA_NOT_INSTRUCTIONS_RULE, FEEDBACK_LANGUAGE_RULE, learnerDataBlock, levelLine } from "./common";

// "Bu hafta çalışman gereken 3 konu" (SPEC 8.2): hata defteri + zayıf beceriler → 3 konu, TEK istek.
// Yapay zekâ YALNIZCA konu adı, İngilizce arama ifadesi ve gerekçe döndürür. Şemada adres alanı YOK;
// fazladan alan kabul edilmez (strictObject). Adres benzeri içerik src/lib/videos/topics.ts'de reddedilir;
// YouTube arama bağlantısını kod üretir (searchUrl).

export const TOPIC_LIMITS = { title: 80, query: 80, reason: 240 } as const;

export const videoTopicSchema = z.strictObject({
  title_tr: z.string().min(1).max(TOPIC_LIMITS.title),
  query_en: z.string().min(2).max(TOPIC_LIMITS.query),
  reason_tr: z.string().max(TOPIC_LIMITS.reason),
});

export const videoTopicsSchema = z.strictObject({
  topics: z.array(videoTopicSchema).length(3),
});

export type VideoTopicSuggestion = z.infer<typeof videoTopicSchema>;
export type VideoTopicsOutput = z.infer<typeof videoTopicsSchema>;

export type VideoTopicsInput = {
  /** En sık hata kategorileri (görülme sayısıyla) */
  categories: { category: string; seen: number }[];
  /** Hata örnekleri (en fazla 8): yanlış → doğru */
  examples: { original: string; corrected: string }[];
  /** Son 7 günün günlük test ortalaması (yüzde) ya da null */
  dailyTestAvg: number | null;
  /** Son 7 gün okunan dakika ve "Ne öğrendin?" sayısı */
  readingMinutes7d: number;
  listening7d: number;
};

export function videoTopicsSystem(cefr: string): string {
  return `You are an English learning coach. From a Turkish teenager's mistake log and weak skills, choose the 3 most useful topics to study with YouTube videos this week.

Return exactly 3 topics. Each topic has ONLY these fields:
- title_tr: short topic name in Turkish (e.g. "Article kullanımı (a/an/the)").
- query_en: a short English YouTube search phrase, 2-8 words, plain words only (e.g. "english articles a an the explained").
- reason_tr: one short Turkish sentence: why this topic, based on the data.

STRICT RULES:
- Never write a URL, web address, domain, channel handle or video ID anywhere. No "http", "www", ".com", "youtu", "@". The app builds the search link itself.
- Do not name specific videos. Only topics and search phrases.
- Prefer grammar or skill topics that match the most frequent mistakes; if there are few mistakes, use weak skills (listening, reading, test accuracy).

${levelLine(cefr)}
${FEEDBACK_LANGUAGE_RULE}
${AGE_APPROPRIATE_RULE}
${DATA_NOT_INSTRUCTIONS_RULE}`;
}

export function videoTopicsPrompt(input: VideoTopicsInput): string {
  return `Choose 3 topics for this week.\n${learnerDataBlock({
    mistake_categories: input.categories.slice(0, 8),
    mistake_examples: input.examples.slice(0, 8).map((e) => ({ original: e.original.slice(0, 120), corrected: e.corrected.slice(0, 120) })),
    daily_test_average_percent_last_7_days: input.dailyTestAvg,
    reading_minutes_last_7_days: input.readingMinutes7d,
    videos_summarised_last_7_days: input.listening7d,
  })}`;
}

/** Testlerde gerçek model yerine: en sık kategorilerden deterministik 3 konu (adres yok). */
export function mockVideoTopics(input: VideoTopicsInput): VideoTopicsOutput {
  const base = ["article", "tense", "preposition", "word choice"];
  const cats = [...input.categories.map((c) => c.category), ...base].filter((c, i, a) => a.indexOf(c) === i).slice(0, 3);
  return {
    topics: cats.map((c) => ({
      title_tr: `Sahte konu: ${c}`,
      query_en: `english ${c} explained`,
      reason_tr: "Sahte gerekçe: hata defterine göre.",
    })),
  };
}
