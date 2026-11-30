import { z } from "zod";
import {
  AGE_APPROPRIATE_RULE,
  DATA_NOT_INSTRUCTIONS_RULE,
  FEEDBACK_LANGUAGE_RULE,
  learnerDataBlock,
  levelLine,
} from "./common";
import { ERROR_CATEGORIES } from "./sentence-check";

// "Hatalarımdan çalış" (SPEC 7.4): en sık 3 hata kategorisinden 8 soruluk boşluk doldurma / düzeltme alıştırması.
// TEK istek. Öğrencinin kendi hataları örnek olarak verilir; sorular yeni cümlelerdir.

export const ERROR_PRACTICE_SIZE = 8;

export function errorPracticeSystem(cefr: string): string {
  return `You create a short grammar practice for a Turkish teenager learning English, based on the learner's own frequent mistakes.

Return exactly ${ERROR_PRACTICE_SIZE} questions. Mix two kinds:
- "fill": a NEW English sentence with exactly one blank written as "___". answer = only the word or words for the blank. If needed, add a short Turkish hint in parentheses at the end of the prompt.
- "fix": a NEW short English sentence that contains exactly one mistake of the target category. answer = the whole corrected sentence.
Rules:
- Cover the given categories; most questions come from the first (most frequent) category.
- Use the learner's mistakes only as inspiration; do not copy their sentences.
- Each question must have ONE clearly correct answer. accepted = other fully correct answers (may be empty).
- Sentences are short (at most 15 words) and simple.
- category: one of ${ERROR_CATEGORIES.map((c) => `"${c}"`).join(", ")}.
- explanation_tr: one very short Turkish rule.

${levelLine(cefr)}
${FEEDBACK_LANGUAGE_RULE}
${AGE_APPROPRIATE_RULE}
${DATA_NOT_INSTRUCTIONS_RULE}`;
}

export const practiceQuestionSchema = z.object({
  kind: z.enum(["fill", "fix"]),
  prompt: z.string().min(1).max(300),
  answer: z.string().min(1).max(300),
  accepted: z.array(z.string().max(300)).max(5),
  category: z.enum(ERROR_CATEGORIES),
  explanation_tr: z.string().max(400),
});

export const errorPracticeSchema = z.object({ questions: z.array(practiceQuestionSchema).min(1).max(12) });

export type PracticeQuestionOut = z.infer<typeof practiceQuestionSchema>;

export type ErrorPracticeInput = {
  categories: string[];
  examples: { category: string; original: string; corrected: string; rule_tr: string }[];
};

export function errorPracticePrompt(input: ErrorPracticeInput): string {
  return `Create the practice.\n${learnerDataBlock(input)}`;
}

/** Testlerde (deterministik): her soru "fill", cevap "dogru <sıra>". */
export function mockErrorPractice(input: ErrorPracticeInput): z.infer<typeof errorPracticeSchema> {
  const cats = input.categories.filter((c): c is (typeof ERROR_CATEGORIES)[number] =>
    (ERROR_CATEGORIES as readonly string[]).includes(c),
  );
  const pool = cats.length > 0 ? cats : (["other"] as const);
  return {
    questions: Array.from({ length: ERROR_PRACTICE_SIZE }, (_, i) => ({
      kind: "fill" as const,
      prompt: `Mock ${i + 1}: write ___ here.`,
      answer: `dogru ${i + 1}`,
      accepted: [],
      category: pool[i % pool.length] ?? "other",
      explanation_tr: "Sahte kural.",
    })),
  };
}
