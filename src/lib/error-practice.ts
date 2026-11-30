import { z } from "zod";
import { ALMOST_MIN_LETTERS } from "@/lib/answer-check";
import { type ErrorCategory, type ErrorEntry, ERROR_CATEGORIES } from "@/lib/error-log";
import { damerauLevenshtein } from "@/lib/text/damerau-levenshtein";

// "Hatalarımdan çalış" (SPEC 7.4): soru modeli, yapay zekâsız alıştırma (kendi hatalı cümlelerin),
// cevap kontrolü ve puan. Saf fonksiyonlar; istemcide ve sunucuda aynı sonucu verir.

export const PRACTICE_SIZE = 8;

export const practiceQuestionSchema = z.object({
  id: z.string().max(20),
  /** fill: boşluk doldur; fix: hatalı cümleyi düzelt (yapay zekâ); rewrite: kendi hatalı cümleni düzelt */
  kind: z.enum(["fill", "fix", "rewrite"]),
  prompt: z.string().min(1).max(1000),
  answer: z.string().min(1).max(1000),
  accepted: z.array(z.string().max(1000)).max(5),
  category: z.enum(ERROR_CATEGORIES),
  explanationTr: z.string().max(400),
});

export type PracticeQuestion = z.infer<typeof practiceQuestionSchema>;

export type PracticeSource = "ai" | "own";

export type PracticeResult = "correct" | "almost" | "wrong";

export const practiceAnswerSchema = z.object({
  questionId: z.string().max(20),
  answer: z.string().max(1000),
  appealed: z.boolean(),
});

export type PracticeAnswer = z.infer<typeof practiceAnswerSchema> & { result: PracticeResult };

/**
 * Karşılaştırma için normalize: küçük harf, kıvrık tırnak/kesme düz, noktalama (kesme hariç) atılır, boşluklar
 * sadeleşir. Baştaki "a/an/the" ATILMAZ: article hataları alıştırmanın konusu.
 */
export function normalizePractice(text: string): string {
  return text
    .toLocaleLowerCase("en")
    .replace(/[‘’ʼ`]/g, "'")
    .replace(/[^\p{L}\p{N}'\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Cevap kontrolü (SPEC 5.6 + 7.4): birebir (normalize) doğru; düzeltme yalnızca büyük harfse harf duyarlı. Boşluk doldurmada 5+ harfli cevapta tek harf
 * farkı "neredeyse" (doğru sayılır). Cümle düzeltmede yalnızca birebir: tek harf "a/an" farkı hatanın kendisi olabilir.
 */
export function checkPracticeAnswer(
  answer: string,
  q: Pick<PracticeQuestion, "kind" | "answer" | "accepted"> & { prompt?: string },
): PracticeResult {
  const given = normalizePractice(answer);
  if (given === "") return "wrong";
  // Hata yalnızca büyük/küçük harfteyse ("i" → "I") karşılaştırma harf duyarlı olur; yoksa soruyu aynen
  // yazmak doğru sayılırdı.
  if (q.kind !== "fill" && q.prompt !== undefined && normalizePractice(q.prompt) === normalizePractice(q.answer)) {
    const exact = (t: string) => t.replace(/[‘’ʼ`]/g, "'").replace(/[^\p{L}\p{N}'\s]/gu, " ").replace(/\s+/g, " ").trim();
    return [q.answer, ...q.accepted].map(exact).includes(exact(answer)) ? "correct" : "wrong";
  }
  const candidates = [...new Set([q.answer, ...q.accepted].map(normalizePractice).filter((c) => c !== ""))];
  if (candidates.includes(given)) return "correct";
  if (q.kind === "fill") {
    const close = candidates.some(
      (c) => c.replace(/\s/g, "").length >= ALMOST_MIN_LETTERS && damerauLevenshtein(given, c) === 1,
    );
    if (close) return "almost";
  }
  return "wrong";
}

export function isPracticePassing(a: Pick<PracticeAnswer, "result" | "appealed">): boolean {
  return a.appealed || a.result === "correct" || a.result === "almost";
}

export function scorePractice(answers: readonly Pick<PracticeAnswer, "result" | "appealed">[]): {
  correct: number;
  total: number;
  percent: number;
} {
  const correct = answers.filter(isPracticePassing).length;
  const total = answers.length;
  return { correct, total, percent: total === 0 ? 0 : Math.round((correct / total) * 100) };
}

/** Hatanın geçtiği cümlenin düzeltilmiş hali: kayıtlı değilse orijinal parça cümlede düzeltilir. */
function correctedExample(e: Pick<ErrorEntry, "example" | "exampleCorrected" | "original" | "corrected">): string | null {
  if (!e.example) return null;
  if (e.exampleCorrected) return e.exampleCorrected;
  return e.example.includes(e.original) ? e.example.replace(e.original, e.corrected) : null;
}

/**
 * Yapay zekâ kapalıyken (ya da cevap vermezse): kendi hatalı cümlelerini düzeltip yeniden yazarsın (SPEC 7.4).
 * Liste zaten en sık görülen üstte sıralı gelir; en çok 8 soru. Cümle yoksa hatalı parçanın kendisi sorulur.
 */
export function buildOwnErrorQuestions(entries: readonly ErrorEntry[], size = PRACTICE_SIZE): PracticeQuestion[] {
  const questions: PracticeQuestion[] = [];
  const seen = new Set<string>();
  for (const e of entries) {
    if (questions.length >= size) break;
    const fixed = correctedExample(e);
    const prompt = fixed && e.example ? e.example : e.original;
    const answer = fixed && e.example ? fixed : e.corrected;
    const key = normalizePractice(prompt);
    if (seen.has(key) || normalizePractice(answer) === "" || normalizePractice(answer) === key) continue;
    seen.add(key);
    questions.push({
      id: String(questions.length + 1),
      kind: "rewrite",
      prompt,
      answer,
      accepted: [],
      category: e.category,
      explanationTr: e.ruleTr,
    });
  }
  return questions;
}

/** Yapay zekâya örnek olarak gidecek hatalar: en sık kategorilerden, kategori başına en çok 4. */
export function practiceExamples(
  entries: readonly ErrorEntry[],
  categories: readonly ErrorCategory[],
): { category: ErrorCategory; original: string; corrected: string; rule_tr: string }[] {
  return categories.flatMap((c) =>
    entries
      .filter((e) => e.category === c)
      .slice(0, 4)
      .map((e) => ({ category: c, original: e.original, corrected: e.corrected, rule_tr: e.ruleTr })),
  );
}
