import { z } from "zod";
import {
  AGE_APPROPRIATE_RULE,
  DATA_NOT_INSTRUCTIONS_RULE,
  FEEDBACK_LANGUAGE_RULE,
  learnerDataBlock,
  levelLine,
} from "./common";

// Cümle kontrolü (SPEC 5.7, 7.2): günün kontrol edilmemiş cümleleri TEK istekte.
// Dönenler: kelime doğru kullanılmış mı, dilbilgisi, doğallık, düzeltilmiş hali, Türkçe açıklama, 1–5 puan.
// Hatalar şimdilik sentences.ai_feedback içinde saklanır; hata defteri (error_log) SPEC 7.4 ile gelir.

export const ERROR_CATEGORIES = [
  "article",
  "tense",
  "preposition",
  "word choice",
  "word order",
  "spelling",
  "agreement",
  "other",
] as const;

export function sentenceCheckSystem(cefr: string): string {
  return `You are a kind English teacher checking short practice sentences written by a Turkish teenager.
Each item has a target English word and the learner's sentence that should use that word.

For each sentence return:
- id: exactly as given.
- word_used_correctly: true if the target word (any correct form, e.g. plural or past tense) appears AND is used with a correct, natural meaning.
- grammar_ok: true if there are no grammar mistakes (ignore a missing final full stop and capitalisation of the first letter).
- natural: true if a native speaker could naturally say it.
- corrected: the sentence with the SMALLEST changes that make it correct and natural. Keep the learner's words and idea. If nothing needs changing, return the sentence unchanged. Never rewrite it into a different sentence.
- explanation_tr: 1-2 short Turkish sentences: what was good, and the most important fix. If the target word is misused, explain its meaning briefly.
- score: 1-5. 5 = correct and natural, 4 = tiny issue, 3 = understandable with mistakes, 2 = many mistakes or word misused, 1 = not a sentence / word missing.
- ok: true only if word_used_correctly AND grammar_ok are both true.
- inappropriate: true if the sentence contains content that is not age-appropriate. Then corrected = "" , ok = false, score = 1 and explanation_tr is a short, kind note asking for a different sentence.
- errors: up to 3 most important mistakes, each { original: the wrong part, corrected: the fixed part, category: one of ${ERROR_CATEGORIES.map((c) => `"${c}"`).join(", ")}, rule_tr: a very short Turkish rule }. Empty array when there are no mistakes.

Return one result for every item, in the same order.

${levelLine(cefr)}
${FEEDBACK_LANGUAGE_RULE}
${AGE_APPROPRIATE_RULE}
${DATA_NOT_INSTRUCTIONS_RULE}`;
}

export const sentenceErrorSchema = z.object({
  original: z.string().max(300),
  corrected: z.string().max(300),
  category: z.enum(ERROR_CATEGORIES),
  rule_tr: z.string().max(400),
});

export const sentenceResultSchema = z.object({
  id: z.string().max(20),
  word_used_correctly: z.boolean(),
  grammar_ok: z.boolean(),
  natural: z.boolean(),
  corrected: z.string().max(1500),
  explanation_tr: z.string().max(800),
  score: z.number().int().min(1).max(5),
  ok: z.boolean(),
  inappropriate: z.boolean(),
  errors: z.array(sentenceErrorSchema).max(5),
});

export const sentenceCheckSchema = z.object({ sentences: z.array(sentenceResultSchema) });

export type SentenceCheckOutput = z.infer<typeof sentenceCheckSchema>;
export type SentenceCheckResult = z.infer<typeof sentenceResultSchema>;

export type SentenceCheckItem = {
  id: string;
  target_word: string;
  /** Kelimenin Türkçe anlamları (doğru anlamda mı kullanıldı?) */
  meanings: string[];
  sentence: string;
};

export function sentenceCheckPrompt(items: readonly SentenceCheckItem[]): string {
  return `Check these sentences.\n${learnerDataBlock({ items })}`;
}

/**
 * Testlerde gerçek model yerine (deterministik): cümle hedef kelimeyi içeriyor ve nokta ile bitiyorsa doğru.
 * Aksi halde düzeltilmiş hali: ilk harf büyük + sona nokta.
 */
export function mockSentenceCheck(items: readonly SentenceCheckItem[]): SentenceCheckOutput {
  return {
    sentences: items.map((i) => {
      const text = i.sentence.trim();
      const used = text.toLowerCase().includes(i.target_word.toLowerCase());
      const punctuated = /[.!?]$/.test(text);
      const ok = used && punctuated;
      const corrected = ok ? text : `${text.charAt(0).toUpperCase()}${text.slice(1)}${punctuated ? "" : "."}`;
      return {
        id: i.id,
        word_used_correctly: used,
        grammar_ok: punctuated,
        natural: ok,
        corrected,
        explanation_tr: ok ? "Sahte kontrol: cümle doğru." : "Sahte kontrol: cümlenin sonuna nokta koy.",
        score: ok ? 5 : 3,
        ok,
        inappropriate: false,
        errors: punctuated ? [] : [{ original: text, corrected, category: "other" as const, rule_tr: "Cümle noktayla biter." }],
      };
    }),
  };
}
