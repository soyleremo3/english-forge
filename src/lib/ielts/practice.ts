import { z } from "zod";
import { countWords } from "@/lib/text/word-count";

// IELTS Reading ve Listening alıştırmaları (SPEC 9.4): içerik şeması, kodla doğrulama, cevap kontrolü. Saf, testli.
// Cevaplar istemciye gönderilmez: `publicReading` / `publicListening` cevapsız sürümü verir.

export const PARAGRAPH_LETTERS = ["A", "B", "C", "D", "E"] as const;
export const TFNG = ["TRUE", "FALSE", "NOT_GIVEN"] as const;
export type Tfng = (typeof TFNG)[number];

/** Boşluk işareti: soru cümlesinde bir kez geçer. */
export const GAP = "____";
export const GAP_MAX_WORDS = 2;

const text = (min: number, max: number) => z.string().trim().min(min).max(max);

const gapSchema = z
  .object({
    sentence: text(15, 300),
    answer: text(1, 40),
    alternatives: z.array(text(1, 40)).max(3),
  })
  .strict();

export const readingSetSchema = z
  .object({
    title: text(3, 120),
    paragraphs: z.array(text(150, 1500)).length(5),
    tfng: z.array(z.object({ statement: text(10, 300), answer: z.enum(TFNG) }).strict()).length(4),
    headings: z
      .object({
        options: z.array(text(3, 120)).length(7),
        answers: z
          .array(z.object({ paragraph: z.enum(PARAGRAPH_LETTERS), heading: z.number().int().min(0).max(6) }).strict())
          .length(3),
      })
      .strict(),
    gaps: z.array(gapSchema).length(3),
  })
  .strict();
export type ReadingSet = z.infer<typeof readingSetSchema>;

export const SPEAKERS = ["A", "B"] as const;

export const listeningSetSchema = z
  .object({
    title: text(3, 120),
    /** İki konuşmacılı ya da tek kişilik; konuşmacı A/B */
    lines: z.array(z.object({ speaker: z.enum(SPEAKERS), text: text(2, 600) }).strict()).min(4).max(40),
    mcq: z
      .array(
        z
          .object({
            question: text(8, 300),
            options: z.array(text(1, 150)).length(3),
            answer: z.number().int().min(0).max(2),
          })
          .strict(),
      )
      .length(4),
    gaps: z.array(gapSchema).length(4),
  })
  .strict();
export type ListeningSet = z.infer<typeof listeningSetSchema>;

/** Metin uzunluk aralıkları (kelime): yapay zekâ biraz saparsa da kabul edilir (SPEC 9.4'teki hedefin geniş hali). */
export const READING_WORDS = { min: 300, max: 650 } as const;
export const LISTENING_WORDS = { min: 200, max: 500 } as const;

/** Karşılaştırma için normalize: küçük harf, baş/son noktalama ve boşluk yok, iç boşluk tek. Yazım aynen kalır. */
export function normalizeGap(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFC")
    .replace(/[\u2018\u2019]/g, "'")
    .trim()
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}%]+$/gu, "")
    .replace(/\s+/g, " ");
}

/** Cevap metinde kelime sınırıyla geçiyor mu (büyük/küçük harf önemsiz). */
function appearsIn(haystack: string, needle: string): boolean {
  const n = normalizeGap(needle);
  if (n === "") return false;
  const escaped = n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+");
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}($|[^\\p{L}\\p{N}])`, "iu").test(haystack.toLowerCase());
}

function gapIssues(gaps: readonly z.infer<typeof gapSchema>[], source: string, prefix: string): string[] {
  const issues: string[] = [];
  gaps.forEach((g, i) => {
    if (g.sentence.split(GAP).length !== 2) issues.push(`${prefix}${i + 1}: boşluk işareti bir kez geçmeli`);
    if (countWords(g.answer) > GAP_MAX_WORDS) issues.push(`${prefix}${i + 1}: cevap en fazla iki kelime`);
    if (!appearsIn(source, g.answer)) issues.push(`${prefix}${i + 1}: cevap metinde geçmiyor`);
    if (g.alternatives.some((a) => countWords(a) > GAP_MAX_WORDS)) issues.push(`${prefix}${i + 1}: alternatif çok uzun`);
  });
  return issues;
}

/** Şemanın ötesindeki kurallar (SPEC 9.4). Boş liste = geçerli. */
export function readingIssues(set: ReadingSet): string[] {
  const issues: string[] = [];
  const passage = set.paragraphs.join("\n\n");
  const words = countWords(passage);
  if (words < READING_WORDS.min || words > READING_WORDS.max) issues.push(`metin ${words} kelime`);
  const paras = set.headings.answers.map((a) => a.paragraph);
  if (new Set(paras).size !== paras.length) issues.push("başlık sorularında tekrar eden paragraf");
  const heads = set.headings.answers.map((a) => a.heading);
  if (new Set(heads).size !== heads.length) issues.push("aynı başlık iki kez doğru");
  if (new Set(set.headings.options.map((o) => o.toLowerCase())).size !== set.headings.options.length)
    issues.push("tekrar eden başlık");
  issues.push(...gapIssues(set.gaps, passage, "boşluk "));
  return issues;
}

export function listeningScript(set: Pick<ListeningSet, "lines">): string {
  return set.lines.map((l) => l.text).join(" ");
}

export function listeningIssues(set: ListeningSet): string[] {
  const issues: string[] = [];
  const script = listeningScript(set);
  const words = countWords(script);
  if (words < LISTENING_WORDS.min || words > LISTENING_WORDS.max) issues.push(`metin ${words} kelime`);
  set.mcq.forEach((q, i) => {
    if (new Set(q.options.map((o) => o.toLowerCase())).size !== 3) issues.push(`seçmeli ${i + 1}: tekrar eden seçenek`);
  });
  issues.push(...gapIssues(set.gaps, script, "boşluk "));
  return issues;
}

export const validReading = (s: ReadingSet) => readingIssues(s).length === 0;
export const validListening = (s: ListeningSet) => listeningIssues(s).length === 0;

// --- Soru listesi ve cevap kontrolü --------------------------------------------------------------------

export type PracticeQuestion =
  | { kind: "tfng"; n: number; text: string }
  | { kind: "heading"; n: number; paragraph: (typeof PARAGRAPH_LETTERS)[number] }
  | { kind: "gap"; n: number; text: string }
  | { kind: "mcq"; n: number; text: string; options: string[] };

/** Doğru cevap (karşılaştırma için metin): TFNG anahtarı, başlık sırası, seçenek sırası ya da boşluk cevapları. */
type Key = { kind: "exact"; value: string } | { kind: "gap"; accepted: string[] };

function readingKeys(set: ReadingSet): Key[] {
  return [
    ...set.tfng.map((q): Key => ({ kind: "exact", value: q.answer })),
    ...set.headings.answers.map((a): Key => ({ kind: "exact", value: String(a.heading) })),
    ...set.gaps.map((g): Key => ({ kind: "gap", accepted: [g.answer, ...g.alternatives] })),
  ];
}

function listeningKeys(set: ListeningSet): Key[] {
  return [
    ...set.mcq.map((q): Key => ({ kind: "exact", value: String(q.answer) })),
    ...set.gaps.map((g): Key => ({ kind: "gap", accepted: [g.answer, ...g.alternatives] })),
  ];
}

export function readingQuestions(set: ReadingSet): PracticeQuestion[] {
  let n = 0;
  return [
    ...set.tfng.map((q): PracticeQuestion => ({ kind: "tfng", n: ++n, text: q.statement })),
    ...set.headings.answers.map((a): PracticeQuestion => ({ kind: "heading", n: ++n, paragraph: a.paragraph })),
    ...set.gaps.map((g): PracticeQuestion => ({ kind: "gap", n: ++n, text: g.sentence })),
  ];
}

export function listeningQuestions(set: ListeningSet): PracticeQuestion[] {
  let n = 0;
  return [
    ...set.mcq.map((q): PracticeQuestion => ({ kind: "mcq", n: ++n, text: q.question, options: [...q.options] })),
    ...set.gaps.map((g): PracticeQuestion => ({ kind: "gap", n: ++n, text: g.sentence })),
  ];
}

/** Boşluk cevabı: kelime sınırı aşılırsa yanlış; büyük harf ve baş/son noktalama önemsiz; yazım birebir. */
export function checkGap(answer: string, accepted: readonly string[]): boolean {
  const a = normalizeGap(answer);
  if (a === "" || countWords(a) > GAP_MAX_WORDS) return false;
  return accepted.some((x) => normalizeGap(x) === a);
}

function checkOne(answer: string, key: Key): boolean {
  if (key.kind === "exact") return answer.trim() === key.value;
  return checkGap(answer, key.accepted);
}

export type PracticeResult = {
  answers: string[];
  results: boolean[];
  correct: number;
  total: number;
};

export const practiceResultSchema = z.object({
  answers: z.array(z.string().max(100)),
  results: z.array(z.boolean()),
  correct: z.number().int().min(0),
  total: z.number().int().min(1),
});

function grade(keys: readonly Key[], answers: readonly string[]): PracticeResult {
  const clean = keys.map((_k, i) => (answers[i] ?? "").slice(0, 100));
  const results = keys.map((k, i) => checkOne(clean[i]!, k));
  return { answers: clean, results, correct: results.filter(Boolean).length, total: keys.length };
}

export const gradeReading = (set: ReadingSet, answers: readonly string[]) => grade(readingKeys(set), answers);
export const gradeListening = (set: ListeningSet, answers: readonly string[]) => grade(listeningKeys(set), answers);

/** Ekranda doğru cevap metni (sonuç sayfası). */
export function readingCorrectLabels(set: ReadingSet): string[] {
  return [
    ...set.tfng.map((q) => q.answer.replace("_", " ")),
    ...set.headings.answers.map((a) => set.headings.options[a.heading]!),
    ...set.gaps.map((g) => g.answer),
  ];
}

export function listeningCorrectLabels(set: ListeningSet): string[] {
  return [...set.mcq.map((q) => q.options[q.answer]!), ...set.gaps.map((g) => g.answer)];
}

// --- Deneme konusu (ielts_attempts.prompt) ve istemciye giden cevapsız sürüm ----------------------------

export const practicePromptSchema = z.discriminatedUnion("task", [
  z.object({ task: z.literal("reading"), origin: z.enum(["ai", "bank"]), set: readingSetSchema }).strict(),
  z.object({ task: z.literal("listening"), origin: z.enum(["ai", "bank"]), set: listeningSetSchema }).strict(),
]);
export type PracticePrompt = z.infer<typeof practicePromptSchema>;

export type PublicReading = {
  title: string;
  paragraphs: string[];
  headingOptions: string[];
  questions: PracticeQuestion[];
};

export type PublicListening = {
  title: string;
  lines: ListeningSet["lines"];
  questions: PracticeQuestion[];
};

export function publicReading(set: ReadingSet): PublicReading {
  return { title: set.title, paragraphs: [...set.paragraphs], headingOptions: [...set.headings.options], questions: readingQuestions(set) };
}

export function publicListening(set: ListeningSet): PublicListening {
  return { title: set.title, lines: set.lines.map((l) => ({ ...l })), questions: listeningQuestions(set) };
}

/** Başlık listesinde Roma rakamı (i–vii). */
export const ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii"] as const;
