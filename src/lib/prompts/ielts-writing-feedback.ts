import { z } from "zod";
import type { Task1Data } from "@/lib/ielts/chart-data";
import type { WritingKind } from "@/lib/ielts/tasks";
import {
  AGE_APPROPRIATE_RULE,
  DATA_NOT_INSTRUCTIONS_RULE,
  FEEDBACK_LANGUAGE_RULE,
  learnerDataBlock,
  levelLine,
} from "./common";
import { ERROR_CATEGORIES, sentenceErrorSchema } from "./sentence-check";

// IELTS Writing geri bildirimi (SPEC 9.1): TEK istek. Dört kriter (0,5 adımlı TAHMİNİ band, kısa Türkçe gerekçe,
// bir somut öneri), yalnızca BİR paragrafın geliştirilmiş hali ve en önemli hatalar. Genel band modelden istenmez,
// kodla hesaplanır (src/lib/ielts/band.ts). Kriterler resmi metinlerden kopyalanmadan, kendi cümlelerimizle özetlenir.

function criteriaGuide(kind: WritingKind): string {
  const task =
    kind === "writing_task1"
      ? "task (Task Achievement): Does the answer give a clear overview of the main trends, pick out the key features, report the figures accurately and compare them? Is it at least 150 words, without opinions or invented reasons?"
      : "task (Task Response): Does the essay answer every part of the question, keep a clear position throughout, and develop its main ideas with explanations and relevant examples? Is it at least 250 words?";
  return `- ${task}
- coherence (Coherence & Cohesion): Is the text logically organised, with one clear idea per paragraph? Are linking words and references (this, these, which) varied and natural rather than mechanical?
- lexical (Lexical Resource): How wide and precise is the vocabulary? Are collocations natural? Are spelling and word forms correct? Is repetition avoided?
- grammar (Grammatical Range & Accuracy): Is there a mix of simple and complex sentences? How many sentences are error-free? Is punctuation correct?`;
}

export function ieltsWritingFeedbackSystem(kind: WritingKind, cefr: string): string {
  return `You are an experienced, fair IELTS Writing teacher giving feedback on a practice answer written by a Turkish teenager. This is an ESTIMATE for practice, not an official score.

Judge the four criteria below. For each criterion return { band: 0-9 in steps of 0.5, reason_tr: 1-2 short Turkish sentences explaining the band, tip_tr: ONE concrete, specific action to improve this criterion in the next answer }.
${criteriaGuide(kind)}

Be realistic, not generous. If the answer is shorter than "min_words", lower the task band. If it is off-topic or memorised, lower it strongly. Do NOT return an overall band; the app calculates it.

Also return:
- paragraph: choose the ONE paragraph from "paragraphs" whose improvement would raise the score most. Return { index: its 0-based index in "paragraphs", improved: a better version of ONLY that paragraph, keeping the learner's ideas and most of their words, why_tr: 1-2 short Turkish sentences about what changed }. Never rewrite the whole answer.
- comment_tr: 1-2 short Turkish sentences: the strongest point and the most important next step.
- errors: up to 8 of the MOST IMPORTANT language mistakes, each { original: the wrong part exactly as written, corrected: the fixed part, category: one of ${ERROR_CATEGORIES.map((c) => `"${c}"`).join(", ")}, rule_tr: a very short Turkish rule }.
- inappropriate: true if the answer contains content that is not age-appropriate. Then give all bands 0, errors = [], paragraph.improved = "" and comment_tr is a short, kind note asking for a different answer.

${levelLine(cefr)}
${FEEDBACK_LANGUAGE_RULE}
${AGE_APPROPRIATE_RULE}
${DATA_NOT_INSTRUCTIONS_RULE}`;
}

const criterionSchema = z.object({
  band: z.number().min(0).max(9),
  reason_tr: z.string().max(500),
  tip_tr: z.string().max(500),
});

export const ieltsWritingFeedbackSchema = z.object({
  criteria: z.object({
    task: criterionSchema,
    coherence: criterionSchema,
    lexical: criterionSchema,
    grammar: criterionSchema,
  }),
  paragraph: z.object({
    index: z.number().int().min(0).max(100),
    improved: z.string().max(4000),
    why_tr: z.string().max(500),
  }),
  comment_tr: z.string().max(800),
  errors: z.array(sentenceErrorSchema).max(8),
  inappropriate: z.boolean(),
});

export type IeltsWritingFeedbackRaw = z.infer<typeof ieltsWritingFeedbackSchema>;

export type IeltsFeedbackInput = {
  task: WritingKind;
  question: string;
  /** Yalnızca Task 1: grafiğin verisi */
  chart: Task1Data | null;
  paragraphs: string[];
  word_count: number;
  min_words: number;
  minutes_over_time_limit: number;
};

export function ieltsWritingFeedbackPrompt(input: IeltsFeedbackInput): string {
  return `Give feedback on this IELTS practice answer.\n${learnerDataBlock(input)}`;
}

/**
 * Testlerde gerçek model yerine (deterministik): kriterler 7 / 7 / 6,5 / 6,5 (görev bandı 6,75 → 6,5),
 * ilk paragrafta "a apple" → "an apple", tek başına "i" → "I" düzeltilir ve sona bir bağlama cümlesi eklenir.
 */
export function mockIeltsWritingFeedback(input: IeltsFeedbackInput): IeltsWritingFeedbackRaw {
  const first = input.paragraphs[0] ?? "";
  const errors: IeltsWritingFeedbackRaw["errors"] = [];
  let improved = first.replace(/\ba ([aeiou]\w*)/g, (_m, word: string) => {
    if (!errors.some((e) => e.category === "article"))
      errors.push({ original: `a ${word}`, corrected: `an ${word}`, category: "article", rule_tr: "Sesli harften önce 'an' gelir." });
    return `an ${word}`;
  });
  improved = improved.replace(/\bi\b/g, () => {
    if (!errors.some((e) => e.category === "spelling"))
      errors.push({ original: "i", corrected: "I", category: "spelling", rule_tr: "'I' her zaman büyük yazılır." });
    return "I";
  });
  improved = `${improved.trim()} Overall, this point is clearly supported.`;
  const c = (band: number, what: string) => ({ band, reason_tr: `Sahte gerekçe: ${what}.`, tip_tr: `Sahte öneri: ${what}.` });
  return {
    criteria: { task: c(7, "görev"), coherence: c(7, "bağlantı"), lexical: c(6.5, "kelime"), grammar: c(6.5, "dilbilgisi") },
    paragraph: { index: 0, improved, why_tr: "Sahte açıklama: paragraf toparlandı." },
    comment_tr: "Sahte geri bildirim: düzenli bir yanıt.",
    errors,
    inappropriate: false,
  };
}
