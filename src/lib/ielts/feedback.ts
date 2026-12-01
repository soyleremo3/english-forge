import { z } from "zod";
import type { IeltsWritingFeedbackRaw } from "@/lib/prompts/ielts-writing-feedback";
import { sentenceErrorSchema } from "@/lib/prompts/sentence-check";
import { snapHalf, WRITING_CRITERIA, writingTaskBand } from "./band";

// Kaydedilen IELTS geri bildirimi (ielts_attempts.feedback, SPEC 9.1). Model cevabı kodla işlenir:
// kriter bandları 0,5 adıma getirilir, görev bandı kodla hesaplanır, geliştirilen paragrafın ORİJİNALİ metinden alınır.

const storedCriterion = z.object({ band: z.number().min(0).max(9), reason_tr: z.string(), tip_tr: z.string() });

export const ieltsFeedbackSchema = z.object({
  criteria: z.object({
    task: storedCriterion,
    coherence: storedCriterion,
    lexical: storedCriterion,
    grammar: storedCriterion,
  }),
  band: z.number().min(0).max(9),
  paragraph: z
    .object({ index: z.number().int().min(0), original: z.string(), improved: z.string(), why_tr: z.string() })
    .nullable(),
  comment_tr: z.string(),
  errors: z.array(sentenceErrorSchema),
  inappropriate: z.boolean(),
});

export type IeltsFeedback = z.infer<typeof ieltsFeedbackSchema>;
export type IeltsBands = IeltsFeedback["criteria"];

/** Paragraflar: boş satırla ayrılmış bloklar; hiç boş satır yoksa tek satır sonları. Boşlar atılır. */
export function splitParagraphs(text: string): string[] {
  const trimmed = text.trim();
  if (trimmed === "") return [];
  const blocks = trimmed.split(/\n\s*\n/);
  const parts = blocks.length > 1 ? blocks : trimmed.split(/\n/);
  return parts.map((p) => p.trim()).filter((p) => p !== "");
}

export function buildIeltsFeedback(raw: IeltsWritingFeedbackRaw, response: string): IeltsFeedback {
  if (raw.inappropriate) {
    const zero = { band: 0, reason_tr: "", tip_tr: "" };
    return {
      criteria: { task: zero, coherence: zero, lexical: zero, grammar: zero },
      band: 0,
      paragraph: null,
      comment_tr: raw.comment_tr,
      errors: [],
      inappropriate: true,
    };
  }
  const criteria = Object.fromEntries(
    WRITING_CRITERIA.map((k) => [k, { ...raw.criteria[k], band: snapHalf(raw.criteria[k].band) }]),
  ) as IeltsBands;
  const paragraphs = splitParagraphs(response);
  const index = raw.paragraph.index < paragraphs.length ? raw.paragraph.index : 0;
  const original = paragraphs[index];
  const improved = raw.paragraph.improved.trim();
  return {
    criteria,
    band: writingTaskBand(WRITING_CRITERIA.map((k) => criteria[k].band)),
    paragraph: original !== undefined && improved !== "" ? { index, original, improved, why_tr: raw.paragraph.why_tr } : null,
    comment_tr: raw.comment_tr,
    errors: raw.errors,
    inappropriate: false,
  };
}

export function parseIeltsFeedback(raw: unknown): IeltsFeedback | null {
  const parsed = ieltsFeedbackSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}
