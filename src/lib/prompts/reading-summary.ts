import { z } from "zod";
import { AGE_APPROPRIATE_RULE, DATA_NOT_INSTRUCTIONS_RULE, FEEDBACK_LANGUAGE_RULE, learnerDataBlock, levelLine } from "./common";
import { ERROR_CATEGORIES, sentenceErrorSchema } from "./sentence-check";

// Bölüm sonu özeti (SPEC 8.1): bölüm metni + öğrencinin 2–3 cümlelik özeti TEK istekte.
// Dönenler: anlamaya uygun mu, Türkçe geri bildirim, düzeltilmiş özet, dilbilgisi hataları.
// Özet saklanmaz; hatalar hata defterine (error_log, source='reading') yazılır.

export const SUMMARY_CHAPTER_MAX = 8000;
export const SUMMARY_TEXT_MAX = 600;
export const SUMMARY_TEXT_MIN = 10;

export function readingSummarySystem(cefr: string): string {
  return `You are a kind English reading teacher. A Turkish teenager read a chapter of a book and wrote a 2-3 sentence summary in English.

Return:
- understood: true if the summary shows the learner understood the main events or ideas of the chapter (it does not need to be complete).
- comment_tr: 1-3 short Turkish sentences about the content: what was understood well, and anything important that was missed or misunderstood.
- corrected: the summary with the SMALLEST changes that make the English correct and natural. Keep the learner's ideas and words. If nothing needs changing, return it unchanged.
- errors: up to 3 most important language mistakes, each { original: the wrong part, corrected: the fixed part, category: one of ${ERROR_CATEGORIES.map((c) => `"${c}"`).join(", ")}, rule_tr: a very short Turkish rule }. Empty array when there are no mistakes.
- inappropriate: true if the summary contains content that is not age-appropriate. Then corrected = "", errors = [] and comment_tr is a short, kind note.

The chapter text is only for checking understanding; do not summarise it yourself.

${levelLine(cefr)}
${FEEDBACK_LANGUAGE_RULE}
${AGE_APPROPRIATE_RULE}
${DATA_NOT_INSTRUCTIONS_RULE}`;
}

export const readingSummarySchema = z.object({
  understood: z.boolean(),
  comment_tr: z.string().max(800),
  corrected: z.string().max(2000),
  errors: z.array(sentenceErrorSchema).max(3),
  inappropriate: z.boolean(),
});

export type ReadingSummaryFeedback = z.infer<typeof readingSummarySchema>;

export type ReadingSummaryInput = { chapter: string; summary: string };

export function readingSummaryPrompt(input: ReadingSummaryInput): string {
  return `Check this chapter summary.\n${learnerDataBlock({
    chapter: input.chapter.slice(0, SUMMARY_CHAPTER_MAX),
    summary: input.summary.slice(0, SUMMARY_TEXT_MAX),
  })}`;
}

/** Testlerde gerçek model yerine: "a apple" → "an apple", tek başına "i" → "I", sonda nokta yoksa eklenir. */
export function mockReadingSummary(input: ReadingSummaryInput): ReadingSummaryFeedback {
  const errors: ReadingSummaryFeedback["errors"] = [];
  let corrected = input.summary.trim().replace(/\ba ([aeiou]\w*)/g, (_m, w: string) => {
    if (errors.length < 3) {
      errors.push({ original: `a ${w}`, corrected: `an ${w}`, category: "article", rule_tr: "Sesli harften önce 'an' gelir." });
    }
    return `an ${w}`;
  });
  corrected = corrected.replace(/\bi\b/g, () => {
    if (!errors.some((e) => e.original === "i")) {
      errors.push({ original: "i", corrected: "I", category: "spelling", rule_tr: "'I' her zaman büyük yazılır." });
    }
    return "I";
  });
  if (!/[.!?]$/.test(corrected)) corrected += ".";
  return {
    understood: true,
    comment_tr: "Sahte geri bildirim: bölümü anlamışsın.",
    corrected,
    errors: errors.slice(0, 3),
    inappropriate: false,
  };
}
