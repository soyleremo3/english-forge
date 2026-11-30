import { z } from "zod";
import {
  AGE_APPROPRIATE_RULE,
  DATA_NOT_INSTRUCTIONS_RULE,
  FEEDBACK_LANGUAGE_RULE,
  learnerDataBlock,
  levelLine,
} from "./common";
import { ERROR_CATEGORIES, sentenceErrorSchema } from "./sentence-check";

// Günlük yazı geri bildirimi (SPEC 7.3): TEK istekte düzeltilmiş metin, en önemli 3–5 hata,
// daha iyi kelime önerileri (mümkünse öğrenilen kelimelerden) ve 150 kelimeyi geçen yazıda tahmini IELTS bandı.

export function journalFeedbackSystem(cefr: string, withBand: boolean): string {
  const band = withBand
    ? `an ESTIMATED IELTS Writing band (0-9, steps of 0.5) for each criterion: task_response, coherence_cohesion, lexical_resource, grammar (Grammatical Range & Accuracy), and overall (their average rounded to the nearest 0.5). Judge it like a free-writing task; be realistic, not generous. Add note_tr: one short Turkish sentence. This is only an estimate.`
    : "null (the text is too short for a band estimate).";
  return `You are a kind English writing teacher giving feedback on a diary entry or free text written by a Turkish teenager.

Return:
- corrected: the whole text with the SMALLEST changes that make it correct and natural. Keep the learner's ideas, words and paragraph breaks. Do not rewrite it in a different style.
- comment_tr: 1-2 short Turkish sentences: what was good and the most important thing to improve.
- errors: the 3 to 5 MOST IMPORTANT mistakes (fewer only if the text has fewer mistakes), each { original: the wrong part exactly as written, corrected: the fixed part, category: one of ${ERROR_CATEGORIES.map((c) => `"${c}"`).join(", ")}, rule_tr: a very short Turkish rule }.
- better_words: up to 5 suggestions to replace a plain or repeated word with a better one, each { original: the learner's word or phrase, suggestion: a better English word or phrase, why_tr: a very short Turkish reason }. Prefer words from "known_words" (words the learner has studied) when they fit naturally.
- band: ${band}
- inappropriate: true if the text contains content that is not age-appropriate. Then corrected = "", errors = [], better_words = [], band = null and comment_tr is a short, kind note asking for a different text.

${levelLine(cefr)}
${FEEDBACK_LANGUAGE_RULE}
${AGE_APPROPRIATE_RULE}
${DATA_NOT_INSTRUCTIONS_RULE}`;
}

const bandScore = z.number().min(0).max(9);

export const journalBandSchema = z.object({
  task_response: bandScore,
  coherence_cohesion: bandScore,
  lexical_resource: bandScore,
  grammar: bandScore,
  overall: bandScore,
  note_tr: z.string().max(400),
});

export const betterWordSchema = z.object({
  original: z.string().max(100),
  suggestion: z.string().max(100),
  why_tr: z.string().max(300),
});

export const journalFeedbackSchema = z.object({
  corrected: z.string().max(12_000),
  comment_tr: z.string().max(800),
  errors: z.array(sentenceErrorSchema).max(5),
  better_words: z.array(betterWordSchema).max(5),
  band: journalBandSchema.nullable(),
  inappropriate: z.boolean(),
});

export type JournalFeedback = z.infer<typeof journalFeedbackSchema>;
export type JournalBand = z.infer<typeof journalBandSchema>;

export type JournalFeedbackInput = {
  title: string;
  text: string;
  /** Öğrenilen kelimelerden en fazla 150 lemma */
  known_words: string[];
};

export function journalFeedbackPrompt(input: JournalFeedbackInput): string {
  return `Give feedback on this text.\n${learnerDataBlock(input)}`;
}

/**
 * Testlerde gerçek model yerine (deterministik): küçük harfle başlayan cümlelerin ilk harfi büyütülür ve
 * cümle içindeki tek başına "i" → "I", "a apple" → "an apple" düzeltilir. Aynı düzeltme bir kez hata sayılır;
 * sıra: article, spelling, other (en çok 5). Band yalnızca istenirse.
 */
export function mockJournalFeedback(input: JournalFeedbackInput, withBand: boolean): JournalFeedback {
  const found = new Map<string, JournalFeedback["errors"][number]>();
  const add = (e: JournalFeedback["errors"][number]) => {
    const key = `${e.category}|${e.original}`;
    if (!found.has(key)) found.set(key, e);
  };
  let corrected = input.text.replace(/\ba ([aeiou]\w*)/g, (_m, word: string) => {
    add({ original: `a ${word}`, corrected: `an ${word}`, category: "article", rule_tr: "Sesli harften önce 'an' gelir." });
    return `an ${word}`;
  });
  corrected = corrected.replace(/(^|[.!?]\s+)([a-z])/g, (_m, pre: string, ch: string) => {
    add({ original: ch, corrected: ch.toUpperCase(), category: "other", rule_tr: "Cümle büyük harfle başlar." });
    return `${pre}${ch.toUpperCase()}`;
  });
  corrected = corrected.replace(/\bi\b/g, () => {
    add({ original: "i", corrected: "I", category: "spelling", rule_tr: "'I' her zaman büyük yazılır." });
    return "I";
  });
  const order = ["article", "spelling", "other"];
  const errors = [...found.values()].sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category));
  const better = /\bgood\b/i.test(input.text)
    ? [{ original: "good", suggestion: input.known_words[0] ?? "great", why_tr: "Sahte öneri: daha güçlü bir kelime." }]
    : [];
  return {
    corrected,
    comment_tr: "Sahte geri bildirim: güzel bir yazı.",
    errors: errors.slice(0, 5),
    better_words: better,
    band: withBand
      ? { task_response: 6, coherence_cohesion: 6, lexical_resource: 5.5, grammar: 5.5, overall: 6, note_tr: "Sahte tahmin." }
      : null,
    inappropriate: false,
  };
}
