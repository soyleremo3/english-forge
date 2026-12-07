import { checkGermanAnswer, type GermanWarning } from "@/lib/answer-check";
import { articlesOf, type DeAux, type DePerson, DE_PERSONS, type DeStudyWord } from "@/lib/de/word";
import { weightedSample } from "@/lib/study/weighting";

// Almancaya özel alıştırmalar (docs/DE_SPEC.md 6): artikel, çoğul, fiil çekimi (Präsens + Perfekt).
// Saf fonksiyonlar: soru üretimi ağırlıklı ve tohumlu (aynı oturum aynı sorular), cevap kontrolü belirlenimci.

export const DE_EXERCISE_KINDS = ["article", "plural", "conjugation"] as const;
export type DeExerciseKind = (typeof DE_EXERCISE_KINDS)[number];

/** Oturum başına soru (DE_SPEC 6). */
export const DE_EXERCISE_QUESTIONS = 10;

/** Alıştırmanın açılması için gereken en az uygun kelime. */
export const DE_EXERCISE_MIN_WORDS: Record<DeExerciseKind, number> = { article: 4, plural: 4, conjugation: 3 };

type Base = { id: string; wordId: number };
export type ArticleItem = Base & { type: "article"; lemma: string; answers: string[] };
export type PluralItem = Base & { type: "plural"; lemma: string; article: string; answers: string[] };
export type PresentItem = Base & { type: "present"; infinitive: string; person: DePerson; answers: string[] };
export type PerfectItem = Base & { type: "perfect"; infinitive: string; aux: DeAux[]; answers: string[] };
/** "Biraz daha çalış" ek tekrarı (DE_SPEC 9): Türkçe anlam → Almanca kelime; FSRS'e yazılmaz. */
export type ReviewItem = Base & {
  type: "review";
  meaning: string;
  lemma: string;
  noun: boolean;
  articles: string[];
  requireArticle: boolean;
  answers: string[];
};
export type DeExerciseItem = ArticleItem | PluralItem | PresentItem | PerfectItem | ReviewItem;

/** de_answers.kind */
export type DeAnswerKind = DeExerciseItem["type"];

export type WeightedWord = { word: DeStudyWord; weight: number };

export function eligible(kind: DeExerciseKind, w: DeStudyWord): boolean {
  if (kind === "article") return w.pos === "noun" && !w.pluralOnly && articlesOf(w).length > 0;
  if (kind === "plural") return w.pos === "noun" && !w.pluralOnly && (w.plural?.length ?? 0) > 0;
  return (
    w.pos === "verb" &&
    (w.participle?.length ?? 0) > 0 &&
    (w.aux?.length ?? 0) > 0 &&
    DE_PERSONS.every((p) => (w.present?.[p]?.length ?? 0) > 0)
  );
}

/** Uygun kelime sayısı alıştırmayı açmaya yetiyor mu. */
export function canPractice(kind: DeExerciseKind, words: readonly DeStudyWord[]): boolean {
  return words.filter((w) => eligible(kind, w)).length >= DE_EXERCISE_MIN_WORDS[kind];
}

/**
 * Soruları üretir: uygun kelimelerden ağırlıkla (önceki yanlışlar ağırlığı artırır) seçilir.
 * Kelime 10'dan azsa ikinci bir turla tamamlanır (aynı kelime arka arkaya gelmez).
 */
export function buildExercise(
  kind: DeExerciseKind,
  words: readonly WeightedWord[],
  rng: () => number,
  count = DE_EXERCISE_QUESTIONS,
): DeExerciseItem[] {
  const pool = words.filter((w) => eligible(kind, w.word));
  if (pool.length < DE_EXERCISE_MIN_WORDS[kind]) return [];
  const picked: DeStudyWord[] = [];
  while (picked.length < count) {
    const round = weightedSample(
      pool.map((w) => ({ item: w.word, weight: w.weight })),
      Math.min(pool.length, count - picked.length),
      rng,
    );
    if (round.length === 0) break;
    // Turlar arasında aynı kelime arka arkaya gelmesin.
    if (picked.length > 0 && round.length > 1 && round[0].wordId === picked.at(-1)?.wordId) round.push(round.shift() as DeStudyWord);
    picked.push(...round);
  }
  return picked.map((w, i) => makeItem(kind, w, i, rng));
}

function makeItem(kind: DeExerciseKind, w: DeStudyWord, index: number, rng: () => number): DeExerciseItem {
  const id = (type: string) => `${type}:${w.wordId}:${index}`;
  if (kind === "article") return { id: id("article"), type: "article", wordId: w.wordId, lemma: w.lemma, answers: articlesOf(w) };
  if (kind === "plural") {
    return { id: id("plural"), type: "plural", wordId: w.wordId, lemma: w.lemma, article: articlesOf(w)[0] ?? "", answers: w.plural ?? [] };
  }
  // Çekim: sırayla Präsens ve Perfekt (yarı yarıya).
  if (index % 2 === 0) {
    const person = DE_PERSONS[Math.floor(rng() * DE_PERSONS.length)] ?? "ich";
    return presentItem(w, index, person);
  }
  return { id: id("perfect"), type: "perfect", wordId: w.wordId, infinitive: w.lemma, aux: w.aux ?? [], answers: w.participle ?? [] };
}

function presentItem(w: DeStudyWord, index: number, person: DePerson): PresentItem {
  return {
    id: `present:${w.wordId}:${index}:${person}`,
    type: "present",
    wordId: w.wordId,
    infinitive: w.lemma,
    person,
    answers: w.present?.[person] ?? [],
  };
}

function reviewItem(w: DeStudyWord, index: number, requireArticle: boolean): ReviewItem {
  return {
    id: `review:${w.wordId}:${index}`,
    type: "review",
    wordId: w.wordId,
    meaning: w.meanings.map((m) => m.text).join(", "),
    lemma: w.lemma,
    noun: w.pos === "noun",
    articles: articlesOf(w),
    requireArticle,
    answers: [w.lemma, ...w.acceptedDe],
  };
}

/** Ek tekrar soruları: ağır (zayıf) kelimeler daha olası, tekrarsız. */
export function buildReview(words: readonly WeightedWord[], rng: () => number, requireArticle: boolean, count = DE_EXERCISE_QUESTIONS): ReviewItem[] {
  const pool = words.filter((w) => w.word.meanings.length > 0);
  const picked = weightedSample(
    pool.map((w) => ({ item: w.word, weight: w.weight })),
    Math.min(count, pool.length),
    rng,
  );
  return picked.map((w, i) => reviewItem(w, i, requireArticle));
}

/**
 * Sunucuda kayıt için soruyu kimliğinden yeniden kurar ("tür:kelime:sıra[:kişi]"). İstemciden gelen cevap
 * listesine güvenilmez; doğru cevaplar kelime verisinden alınır. Geçersiz kimlikte null.
 */
export function rebuildItem(id: string, word: DeStudyWord, requireArticle: boolean): DeExerciseItem | null {
  const [type, wordIdText, indexText, person] = id.split(":");
  const index = Number(indexText);
  if (Number(wordIdText) !== word.wordId || !Number.isInteger(index) || index < 0) return null;
  if (type === "article") return eligible("article", word) ? makeItem("article", word, index, () => 0) : null;
  if (type === "plural") return eligible("plural", word) ? makeItem("plural", word, index, () => 0) : null;
  if (type === "present") {
    if (!eligible("conjugation", word) || !(DE_PERSONS as readonly string[]).includes(person ?? "")) return null;
    return presentItem(word, index, person as DePerson);
  }
  if (type === "perfect") {
    if (!eligible("conjugation", word)) return null;
    return { id: `perfect:${word.wordId}:${index}`, type: "perfect", wordId: word.wordId, infinitive: word.lemma, aux: word.aux ?? [], answers: word.participle ?? [] };
  }
  if (type === "review") return word.meanings.length > 0 ? reviewItem(word, index, requireArticle) : null;
  return null;
}

export type DeExerciseGrade = {
  result: "correct" | "almost" | "wrong";
  warning?: GermanWarning | "aux_wrong";
  /** Yanlışta gösterilecek doğru cevap */
  expected: string;
};

/** Yardımcı fiilin er/sie/es biçimi (Perfekt cevabının gösterimi). */
export const AUX_3SG: Record<DeAux, string> = { haben: "hat", sein: "ist" };

/** Perfekt cevabı istemciden "aux|partizip" olarak gelir. */
export function encodePerfect(aux: string, participle: string): string {
  return `${aux}|${participle}`;
}

const PRONOUNS = new Set(["ich", "du", "er", "sie", "es", "wir", "ihr"]);

/** "ich gehe" → "gehe": soru zaten kişiyi verdiği için baştaki zamir yok sayılır. */
function stripPronoun(answer: string): string {
  const parts = answer.trim().split(/\s+/);
  return parts.length > 1 && PRONOUNS.has((parts[0] ?? "").toLocaleLowerCase("de")) ? parts.slice(1).join(" ") : answer.trim();
}

export function expectedOf(item: DeExerciseItem): string {
  if (item.type === "article") return item.answers.join(" / ");
  if (item.type === "plural") return `die ${item.answers[0] ?? ""}`;
  if (item.type === "present") return item.answers[0] ?? "";
  if (item.type === "review") return item.articles[0] ? `${item.articles[0]} ${item.lemma}` : item.lemma;
  return item.aux.map((a) => `${AUX_3SG[a]} ${item.answers[0] ?? ""}`).join(" / ");
}

export function gradeExercise(item: DeExerciseItem, answer: string): DeExerciseGrade {
  const expected = expectedOf(item);
  if (item.type === "article") {
    return { result: item.answers.includes(answer.trim().toLocaleLowerCase("de")) ? "correct" : "wrong", expected };
  }
  if (item.type === "plural") {
    const r = checkGermanAnswer(answer, item.answers, { noun: true, articles: ["die"], requireArticle: false, tolerance: false });
    return { result: r.result, ...(r.warning ? { warning: r.warning } : {}), expected };
  }
  if (item.type === "present") {
    const r = checkGermanAnswer(stripPronoun(answer), item.answers, { noun: false, tolerance: false });
    return { result: r.result, ...(r.warning ? { warning: r.warning } : {}), expected };
  }
  if (item.type === "review") {
    const r = checkGermanAnswer(answer, item.answers, {
      noun: item.noun,
      ...(item.articles.length > 0 ? { articles: item.articles, requireArticle: item.requireArticle } : {}),
    });
    return { result: r.result, ...(r.warning ? { warning: r.warning } : {}), expected };
  }
  const [aux = "", participle = ""] = answer.split("|");
  if (!(item.aux as string[]).includes(aux)) return { result: "wrong", warning: "aux_wrong", expected };
  const r = checkGermanAnswer(participle, item.answers, { noun: false, tolerance: false });
  return { result: r.result, ...(r.warning ? { warning: r.warning } : {}), expected };
}

/** Hata defteri kategorisi (DE_SPEC 10): artikel → article, çoğul/çekim → agreement, yazım → spelling. */
export function errorCategory(item: DeExerciseItem, grade: DeExerciseGrade): "article" | "agreement" | "spelling" {
  if (item.type === "article" || grade.warning === "article_wrong" || grade.warning === "article_missing") return "article";
  if (grade.warning === "spelling") return "spelling";
  return "agreement";
}

/** Sorunun düz metni (de_answers.prompt, hata defteri). */
export function promptOf(item: DeExerciseItem): string {
  if (item.type === "article") return `___ ${item.lemma}`;
  if (item.type === "plural") return `${item.article} ${item.lemma} → die ___`;
  if (item.type === "present") return `${item.person} ___ (${item.infinitive})`;
  if (item.type === "review") return item.meaning;
  return `er/sie/es ___ ___ (${item.infinitive}, Perfekt)`;
}
