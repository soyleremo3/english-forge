import { z } from "zod";
import { AGE_APPROPRIATE_RULE, DATA_NOT_INSTRUCTIONS_RULE, FEEDBACK_LANGUAGE_RULE, learnerDataBlock, levelLine } from "./common";
import { ERROR_CATEGORIES, sentenceErrorSchema } from "./sentence-check";

// "Ne öğrendin?" kontrolü (SPEC 8.2): video başlığı + öğrencinin 2–3 cümlesi TEK istekte.
// Dönenler: Türkçe yorum, düzeltilmiş hal, dilbilgisi hataları. Hatalar hata defterine (source='video').

export const VIDEO_TITLE_MAX = 300;

export function videoSummarySystem(cefr: string): string {
  return `You are a kind English teacher. A Turkish teenager watched an English video and wrote 2-3 sentences in English about what they learned.

Return:
- comment_tr: 1-2 short Turkish sentences: encourage the learner and comment on how clearly they explained what they learned.
- corrected: the text with the SMALLEST changes that make the English correct and natural. Keep the learner's ideas and words. If nothing needs changing, return it unchanged.
- errors: up to 3 most important language mistakes, each { original: the wrong part, corrected: the fixed part, category: one of ${ERROR_CATEGORIES.map((c) => `"${c}"`).join(", ")}, rule_tr: a very short Turkish rule }. Empty array when there are no mistakes.
- inappropriate: true if the text contains content that is not age-appropriate. Then corrected = "", errors = [] and comment_tr is a short, kind note.

You have not seen the video; only the title is given. Do not judge whether the facts are true.

${levelLine(cefr)}
${FEEDBACK_LANGUAGE_RULE}
${AGE_APPROPRIATE_RULE}
${DATA_NOT_INSTRUCTIONS_RULE}`;
}

export const videoSummarySchema = z.object({
  comment_tr: z.string().max(800),
  corrected: z.string().max(2000),
  errors: z.array(sentenceErrorSchema).max(3),
  inappropriate: z.boolean(),
});

export type VideoSummaryFeedback = z.infer<typeof videoSummarySchema>;

export type VideoSummaryInput = { title: string; text: string };

export function videoSummaryPrompt(input: VideoSummaryInput, maxText = 600): string {
  return `Check what the learner wrote after the video.\n${learnerDataBlock({
    video_title: input.title.slice(0, VIDEO_TITLE_MAX),
    learner_text: input.text.slice(0, maxText),
  })}`;
}

/** Testlerde gerçek model yerine: "a apple" → "an apple", tek başına "i" → "I", sonda nokta yoksa eklenir. */
export function mockVideoSummary(input: VideoSummaryInput): VideoSummaryFeedback {
  const errors: VideoSummaryFeedback["errors"] = [];
  let corrected = input.text.trim().replace(/\ba ([aeiou]\w*)/g, (_m, w: string) => {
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
  return { comment_tr: "Sahte geri bildirim: öğrendiklerini güzel anlatmışsın.", corrected, errors: errors.slice(0, 3), inappropriate: false };
}
