import { z } from "zod";
import grammarFile from "../../../data/de/grammar.json";
import { checkGermanAnswer, type GermanWarning } from "@/lib/answer-check";
import { DE_AUX, DE_GENDERS, DE_PERSONS } from "@/lib/de/word";

// Almanca dilbilgisi mini dersleri (docs/DE_SPEC.md 15). Saf: hem sunucu hem istemci kullanır.
// Açıklama ve örnekler özgün (CLAUDE-LESSON); tablo hücreleri ve cevaplar "b" (dayanak) ile kelime bankasına
// ya da ham Wiktionary tablolarına bağlıdır. Banka dayanakları burada (lessonBasisProblems), ham kaynak
// dayanakları npm run de:verify ile denetlenir; sonuç data/de/verification.json → lessons.

const nonEmpty = z.string().trim().min(1);

/** Bir cevabın ya da tablo hücresinin dayanağı. */
export const lessonBasisSchema = z.union([
  /** Banka: fiilin Präsens biçimi (ayrılabilen fiilde bütün parçalar metinde geçmeli). */
  z.object({ w: nonEmpty, present: z.enum(DE_PERSONS) }).strict(),
  /** Banka: Partizip II metinde geçmeli. */
  z.object({ w: nonEmpty, participle: z.literal(true) }).strict(),
  /** Banka: Perfekt yardımcı fiili bu değeri içermeli. */
  z.object({ w: nonEmpty, aux: z.enum(DE_AUX) }).strict(),
  /** Banka: ismin cinsi bu değeri içermeli. */
  z.object({ w: nonEmpty, gender: z.enum(DE_GENDERS) }).strict(),
  /** Banka: çoğul biçimi metinde geçmeli. */
  z.object({ w: nonEmpty, plural: z.literal(true) }).strict(),
  /** Ham Wiktionary (KAIKKI-EN-DE): lemma + POS girdisinde bu etiketlerin hepsini taşıyan biçim metinde geçmeli. */
  z.object({ p: nonEmpty, pos: nonEmpty, tags: z.array(nonEmpty).min(1) }).strict(),
  /** Ham Wiktionary (KAIKKI-EN-DE): biçimin kendi girdisi (ör. dich) "of" kelimesinin bu etiketli biçimi olmalı; metinde geçmeli. */
  z.object({ f: nonEmpty, pos: nonEmpty, of: nonEmpty, tags: z.array(nonEmpty).min(1) }).strict(),
  /** Ham Wiktionary (KAIKKI-DE): edatın anlamlarından biri bu hâli ("with-dative" / "with-accusative") istemeli. */
  z.object({ prep: nonEmpty, case: z.enum(["dative", "accusative"]) }).strict(),
]);
export type LessonBasis = z.infer<typeof lessonBasisSchema>;

const cellSchema = z.union([z.string(), z.object({ t: nonEmpty, b: z.array(lessonBasisSchema).optional() }).strict()]);
export type LessonCell = z.infer<typeof cellSchema>;

const BLANK = "___";
const hasOneBlank = (s: string) => s.split(BLANK).length === 2;

const fillSchema = z
  .object({
    id: nonEmpty.max(8),
    type: z.literal("fill"),
    q: nonEmpty.refine(hasOneBlank, "boşluk (___) bir kez geçmeli"),
    /** Çekilecek fiil / sıfat (mastar) */
    hint: nonEmpty.optional(),
    a: z.array(nonEmpty).min(1),
    /** Cevap isim: küçük harfle yazılırsa "neredeyse" */
    noun: z.boolean().optional(),
    tr: nonEmpty,
    why: nonEmpty,
    b: z.array(lessonBasisSchema).optional(),
  })
  .strict();

const choiceSchema = z
  .object({
    id: nonEmpty.max(8),
    type: z.literal("choice"),
    q: nonEmpty.refine(hasOneBlank, "boşluk (___) bir kez geçmeli").optional(),
    c: z.array(nonEmpty).min(2).max(4),
    a: z.number().int().min(0),
    tr: nonEmpty,
    why: nonEmpty,
    b: z.array(lessonBasisSchema).optional(),
  })
  .strict()
  .refine((x) => x.a < x.c.length, "doğru şık yok")
  .refine((x) => new Set(x.c).size === x.c.length, "şıklar tekrar ediyor");

export const lessonExerciseSchema = z.union([fillSchema, choiceSchema]);
export type LessonExercise = z.infer<typeof lessonExerciseSchema>;

/** Derslerin bağlanabildiği kaynaklar (docs/DE_SOURCES.md). */
export const LESSON_SOURCE_IDS = ["DW-NICOS", "KAIKKI-EN-DE", "KAIKKI-DE", "CLAUDE-LESSON"] as const;

export const lessonSchema = z
  .object({
    id: z.string().regex(/^[a-z][a-z-]{1,39}$/),
    level: z.enum(["A1", "A2"]),
    title: nonEmpty,
    /** Kuralın kaynağı: en.wiktionary.org girdileri (KAIKKI-EN-DE'nin kaynağı) */
    wikt: z.array(nonEmpty).min(1).max(3),
    source_ids: z.array(z.enum(LESSON_SOURCE_IDS)).min(1),
    explain: z.array(nonEmpty).min(1).max(4),
    table: z.object({ head: z.array(z.string()).min(2), rows: z.array(z.array(cellSchema)).min(1) }).strict().optional(),
    examples: z.array(z.object({ de: nonEmpty, tr: nonEmpty }).strict()).min(2).max(5),
    exercises: z.array(lessonExerciseSchema).min(5).max(10),
    /** Özel adlar (biçim kontrolünden muaf) */
    names: z.array(nonEmpty),
  })
  .strict()
  .refine((l) => !l.table || l.table.rows.every((r) => r.length === l.table?.head.length), "tablo satır uzunluğu başlıkla aynı olmalı")
  .refine((l) => new Set(l.exercises.map((e) => e.id)).size === l.exercises.length, "soru kimlikleri tekrar ediyor")
  .refine((l) => l.source_ids.includes("CLAUDE-LESSON"), "açıklama özgün: CLAUDE-LESSON gerekli");
export type DeLesson = z.infer<typeof lessonSchema>;

export const lessonsFileSchema = z.object({ note: z.string(), license: z.literal("CC BY-SA 4.0"), lessons: z.array(lessonSchema).min(1) });

/** Bütün dersler (sıra = öneri sırası). */
export const DE_LESSONS: readonly DeLesson[] = lessonsFileSchema.parse(grammarFile).lessons;

export function lessonById(id: string): DeLesson | undefined {
  return DE_LESSONS.find((l) => l.id === id);
}

/** Wiktionary bağlantısı (kaynak girdisi). */
export function wiktionaryUrl(lemma: string): string {
  return `https://en.wiktionary.org/wiki/${encodeURIComponent(lemma)}#German`;
}

/** Soru kimliği: "dersId:soruId" (de_answers.item_id). */
export function lessonItemId(lesson: DeLesson, ex: LessonExercise): string {
  return `${lesson.id}:${ex.id}`;
}

export function findLessonItem(itemId: string): { lesson: DeLesson; exercise: LessonExercise } | null {
  const [lessonId, exId] = itemId.split(":");
  const lesson = lessonId ? lessonById(lessonId) : undefined;
  const exercise = lesson?.exercises.find((e) => e.id === exId);
  return lesson && exercise ? { lesson, exercise } : null;
}

/** Doğru cevap metni (ekranda ve hata defterinde). */
export function lessonExpected(ex: LessonExercise): string {
  return ex.type === "fill" ? (ex.a[0] ?? "") : (ex.c[ex.a] ?? "");
}

/** Doğru cevapla tamamlanmış Almanca cümle (parantez içindeki Türkçe ipuçları atılır). */
export function filledSentence(ex: LessonExercise): string {
  const answer = lessonExpected(ex);
  const text = ex.q ? ex.q.replace(BLANK, answer) : answer;
  return text.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
}

/** Ekranda gösterilen soru metni. */
export function lessonPrompt(ex: LessonExercise): string {
  return ex.q ?? ex.tr;
}

export type LessonGrade = { result: "correct" | "almost" | "wrong"; warning?: GermanWarning; expected: string };

/**
 * Ders cevabı kontrolü (DE_SPEC 7): boşluk doldurmada umlaut yazımları (ae/oe/ue/ss) kabul, yazım toleransı yok;
 * isim cevabında küçük harf "neredeyse". Seçmeli soruda şık metni birebir.
 */
export function gradeLessonAnswer(ex: LessonExercise, answer: string): LessonGrade {
  const expected = lessonExpected(ex);
  if (ex.type === "choice") return { result: answer === expected ? "correct" : "wrong", expected };
  const r = checkGermanAnswer(answer, ex.a, { noun: ex.noun === true, tolerance: false });
  return { result: r.result, ...(r.warning ? { warning: r.warning } : {}), expected };
}

/** Ders sonucu yüzdesi (de_lesson_progress.best_score). */
export function lessonScore(correct: number, total: number): number {
  return total > 0 ? Math.round((100 * correct) / total) : 0;
}

// ---------------------------------------------------------------------------
// İçerik kuralları (content test + de:verify)
// ---------------------------------------------------------------------------

/** Kelime ayırma: harf olmayan her şey ayırıcıdır ("…", "→", noktalama). */
export function lessonTokens(text: string): string[] {
  return text.split(/[^\p{L}]+/u).filter(Boolean);
}

/** Dayanağın denetleneceği metin: hücre metni ya da tamamlanmış cümle. */
export type BasisTarget = { where: string; text: string; basis: LessonBasis };

export function lessonBasisTargets(lesson: DeLesson): BasisTarget[] {
  const out: BasisTarget[] = [];
  lesson.table?.rows.forEach((row, r) =>
    row.forEach((cell, c) => {
      if (typeof cell !== "string") for (const b of cell.b ?? []) out.push({ where: `tablo ${r + 1}.${c + 1}`, text: cell.t, basis: b });
    }),
  );
  for (const ex of lesson.exercises) for (const b of ex.b ?? []) out.push({ where: `soru ${ex.id}`, text: filledSentence(ex), basis: b });
  return out;
}

/** Biçim kontrolüne girecek bütün Almanca metinler: tablo hücreleri, örnekler, tamamlanmış cümleler. */
export function lessonGermanTexts(lesson: DeLesson): string[] {
  const cells = lesson.table?.rows.flatMap((row) => row.flatMap((cell) => (typeof cell === "string" ? [] : [cell.t]))) ?? [];
  return [...cells, ...lesson.examples.map((e) => e.de), ...lesson.exercises.map(filledSentence)];
}

/** Banka kelimesinin dayanak için gereken alanları. */
export type BasisWord = {
  genders?: string[] | null;
  plural?: string[] | null;
  present?: Partial<Record<string, string[]>> | null;
  participle?: string[] | null;
  aux?: string[] | null;
};

/** Banka dayanaklarının sorunları (ham kaynak dayanakları burada atlanır; de:verify denetler). */
export function lessonBasisProblems(lesson: DeLesson, words: ReadonlyMap<string, BasisWord>): string[] {
  const problems: string[] = [];
  for (const { where, text, basis } of lessonBasisTargets(lesson)) {
    if (!("w" in basis)) continue;
    const w = words.get(basis.w);
    if (!w) {
      problems.push(`${where}: "${basis.w}" bankada yok`);
      continue;
    }
    const tokens = new Set(lessonTokens(text));
    const anyIn = (forms: readonly string[] | null | undefined) => (forms ?? []).some((f) => lessonTokens(f).every((t) => tokens.has(t)));
    if ("present" in basis && !anyIn(w.present?.[basis.present])) problems.push(`${where}: ${basis.w} ${basis.present} biçimi metinde yok`);
    if ("participle" in basis && !anyIn(w.participle)) problems.push(`${where}: ${basis.w} Partizip II metinde yok`);
    if ("plural" in basis && !anyIn(w.plural)) problems.push(`${where}: ${basis.w} çoğulu metinde yok`);
    if ("aux" in basis && !(w.aux ?? []).includes(basis.aux)) problems.push(`${where}: ${basis.w} yardımcı fiili ${basis.aux} değil`);
    if ("gender" in basis && !(w.genders ?? []).includes(basis.gender)) problems.push(`${where}: ${basis.w} cinsi ${basis.gender} değil`);
  }
  // Seçmeli soruda dayanak yalnızca doğru şıka bakar; yanlış şıklardan biri doğru şıkla aynı olmamalı (şema denetler).
  return problems;
}

/** Hata defteri kategorisi (ERROR_CATEGORIES): dersin konusuna göre. */
export function lessonErrorCategory(lesson: Pick<DeLesson, "id">, ex: Pick<LessonExercise, "type">): "article" | "tense" | "preposition" | "word order" | "agreement" {
  if (["w-fragen", "ja-nein", "weil-dass", "trennbar"].includes(lesson.id) || (lesson.id === "modal" && ex.type === "choice")) return "word order";
  if (["genus", "akkusativ", "possessiv", "dativ", "nicht-kein"].includes(lesson.id)) return "article";
  if (["perfekt", "praeteritum"].includes(lesson.id)) return "tense";
  if (lesson.id === "wechsel") return "preposition";
  return "agreement";
}
