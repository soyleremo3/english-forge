import { z } from "zod";
import type { ErrorCategory } from "@/lib/error-log";
import { type VideoTopicsOutput, videoTopicSchema } from "@/lib/prompts/video-topics";
import { searchUrl } from "./youtube";

// Konu önerileri (SPEC 8.2): yapay zekâ cevabının denetimi, yedek liste, ekranda gösterilen biçim.
// Saf fonksiyonlar. Yapay zekâ ASLA adres üretmez: adres benzeri içerik içeren cevap tamamen reddedilir.

/**
 * Adres benzeri içerik: http(s), www, "://", youtu(be), bilinen alan adı sonları, @kanal, "watch?v=".
 * Arama ifadesi düz kelimelerden oluşmalı.
 */
const LINK_RE =
  /(https?|ftp)\s*:|:\/\/|\bwww\b|youtu|\bwatch\s*\?|[?&]v=|\.(com|be|net|org|io|ly|tv|co|me|app|dev|ai)\b|@[a-z0-9_.-]+|\b[a-z0-9-]+\.[a-z]{2,}\/\S*/i;

export function containsLink(text: string): boolean {
  return LINK_RE.test(text);
}

/** Cevabın herhangi bir alanında adres benzeri bir şey var mı (bütün string değerler, iç içe). */
export function outputHasLink(value: unknown): boolean {
  if (typeof value === "string") return containsLink(value);
  if (Array.isArray(value)) return value.some(outputHasLink);
  if (value && typeof value === "object") return Object.values(value).some(outputHasLink);
  return false;
}

/** Yapay zekâ cevabını kabul eder ya da reddeder (adres benzeri içerik → null). */
export function acceptTopics(output: VideoTopicsOutput): VideoTopicsOutput | null {
  return outputHasLink(output) ? null : output;
}

/** Kaydedilen/ekranda gösterilen konu: bağlantıyı kod üretir. */
export const storedTopicsSchema = z.array(videoTopicSchema).max(3);

export type TopicView = { title: string; query: string; reason: string; href: string };

export function toTopicViews(topics: readonly z.infer<typeof videoTopicSchema>[]): TopicView[] {
  return topics.map((t) => ({ title: t.title_tr, query: t.query_en, reason: t.reason_tr, href: searchUrl(t.query_en) }));
}

/** Yedek konular: hata kategorisi → konu (yapay zekâ kapalı, cevap reddedildi ya da hata). */
const FALLBACK: Record<ErrorCategory | "listening" | "vocabulary", z.infer<typeof videoTopicSchema>> = {
  article: { title_tr: "Article kullanımı (a / an / the)", query_en: "english articles a an the explained", reason_tr: "Hata defterinde article hataları sık görülüyor." },
  tense: { title_tr: "Zamanlar (tenses)", query_en: "english tenses explained simply", reason_tr: "Hata defterinde zaman hataları sık görülüyor." },
  preposition: { title_tr: "Edatlar (in / on / at)", query_en: "english prepositions in on at", reason_tr: "Hata defterinde edat hataları sık görülüyor." },
  "word choice": { title_tr: "Doğru kelime seçimi", query_en: "common english word choice mistakes", reason_tr: "Hata defterinde kelime seçimi hataları sık görülüyor." },
  "word order": { title_tr: "Cümlede kelime sırası", query_en: "english word order sentence structure", reason_tr: "Hata defterinde kelime sırası hataları sık görülüyor." },
  spelling: { title_tr: "Yazım (spelling) kuralları", query_en: "english spelling rules", reason_tr: "Hata defterinde yazım hataları sık görülüyor." },
  agreement: { title_tr: "Özne-yüklem uyumu", query_en: "subject verb agreement english", reason_tr: "Hata defterinde uyum hataları sık görülüyor." },
  other: { title_tr: "Sık yapılan İngilizce hatalar", query_en: "common english grammar mistakes", reason_tr: "Hata defterindeki çeşitli hatalar için." },
  listening: { title_tr: "Dinleme pratiği", query_en: "english listening practice intermediate", reason_tr: "Dinleme becerisini geliştirmek için." },
  vocabulary: { title_tr: "Günlük kelime bilgisi", query_en: "everyday english vocabulary", reason_tr: "Kelime bilgisini genişletmek için." },
};

export function fallbackTopics(categories: readonly ErrorCategory[]): z.infer<typeof videoTopicSchema>[] {
  const keys = [...categories, "listening", "vocabulary", "article", "tense"] as (keyof typeof FALLBACK)[];
  return [...new Set(keys)].slice(0, 3).map((k) => FALLBACK[k]);
}
