import { type AnswerResult, checkAnswer, checkGermanAnswer, type GermanWarning } from "@/lib/answer-check";

// Almanca kelimenin istemcide de kullanılan biçimi ve kuralları (docs/DE_SPEC.md 3, 5, 7). Saf; node modülü yok.

export const DE_GENDERS = ["m", "f", "n"] as const;
export type DeGender = (typeof DE_GENDERS)[number];
export const DE_ARTICLE: Record<DeGender, "der" | "die" | "das"> = { m: "der", f: "die", n: "das" };
export const DE_PERSONS = ["ich", "du", "er", "wir", "ihr", "sie"] as const;
export type DePerson = (typeof DE_PERSONS)[number];
export const DE_AUX = ["haben", "sein"] as const;
export type DeAux = (typeof DE_AUX)[number];
export const DE_POS = [
  "noun",
  "verb",
  "adjective",
  "adverb",
  "pronoun",
  "preposition",
  "conjunction",
  "determiner",
  "numeral",
  "particle",
  "interjection",
] as const;
export type DePos = (typeof DE_POS)[number];

/** Kişi zamirinin ekranda gösterimi: 3. tekil ve 3. çoğul/resmî ayrımı. */
export const DE_PERSON_LABEL: Record<DePerson, string> = {
  ich: "ich",
  du: "du",
  er: "er/sie/es",
  wir: "wir",
  ihr: "ihr",
  sie: "sie/Sie",
};

/** words.de jsonb alanı (scripts/seed-de.ts yazar). */
export type DeGrammar = {
  genders: DeGender[] | null;
  plural: string[] | null;
  plural_none: boolean;
  plural_only: boolean;
  present: Partial<Record<DePerson, string[]>> | null;
  preterite: string[] | null;
  participle: string[] | null;
  aux: DeAux[] | null;
  meanings: { text: string; origin: "wiktionary" | "claude" }[];
  example_de: string;
  cefr_estimated: boolean;
  topic: string | null;
  forms: string[];
  source_ids: string[];
};

/** Kart, sınav ve alıştırmaların kullandığı Almanca kelime. */
export type DeStudyWord = {
  wordId: number;
  userWordId: number;
  lemma: string;
  pos: DePos;
  genders: DeGender[] | null;
  plural: string[] | null;
  pluralNone: boolean;
  pluralOnly: boolean;
  present: Partial<Record<DePerson, string[]>> | null;
  preterite: string[] | null;
  participle: string[] | null;
  aux: DeAux[] | null;
  meanings: { text: string; origin: "wiktionary" | "claude" }[];
  exampleDe: string;
  exampleTr: string | null;
  cefr: string | null;
  /** İtirazla kabul edilen Almanca cevaplar (TR→DE) */
  acceptedDe: string[];
  /** İtirazla kabul edilen Türkçe cevaplar (DE→TR) */
  acceptedTr: string[];
};

export const isDePos = (v: string | null): v is DePos => (DE_POS as readonly string[]).includes(v ?? "");

/** words satırı + user_words alanlarından DeStudyWord üretir; Almanca alanı yoksa null. */
export function toDeStudyWord(row: {
  wordId: number;
  userWordId: number;
  lemma: string;
  pos: string | null;
  cefr: string | null;
  example_tr: string | null;
  de: unknown;
  accepted_answers_en: string[] | null;
  accepted_answers_tr: string[] | null;
}): DeStudyWord | null {
  const de = row.de as Partial<DeGrammar> | null;
  if (!de || typeof de !== "object" || !isDePos(row.pos)) return null;
  return {
    wordId: row.wordId,
    userWordId: row.userWordId,
    lemma: row.lemma,
    pos: row.pos,
    genders: de.genders ?? null,
    plural: de.plural ?? null,
    pluralNone: de.plural_none === true,
    pluralOnly: de.plural_only === true,
    present: de.present ?? null,
    preterite: de.preterite ?? null,
    participle: de.participle ?? null,
    aux: de.aux ?? null,
    meanings: Array.isArray(de.meanings) ? de.meanings : [],
    exampleDe: de.example_de ?? "",
    exampleTr: row.example_tr,
    cefr: row.cefr,
    acceptedDe: row.accepted_answers_en ?? [],
    acceptedTr: row.accepted_answers_tr ?? [],
  };
}

/** İsmin geçerli artikelleri: yalnız çoğulda "die"; ilk değer asıl artikel. */
export function articlesOf(w: Pick<DeStudyWord, "pos" | "genders" | "pluralOnly">): ("der" | "die" | "das")[] {
  if (w.pos !== "noun") return [];
  if (w.pluralOnly) return ["die"];
  return [...new Set((w.genders ?? []).map((g) => DE_ARTICLE[g]))];
}

/** Kartta gösterilen biçim: "das Haus", "die Eltern", "gehen". */
export function displayLemma(w: Pick<DeStudyWord, "pos" | "genders" | "pluralOnly" | "lemma">): string {
  const [article] = articlesOf(w);
  return article ? `${article} ${w.lemma}` : w.lemma;
}

export type DeQuizDirection = "tr_de" | "de_tr";

export type DeGrade = { result: Exclude<AnswerResult, "unsure">; warning?: GermanWarning; articles?: string[] };

/** Sınav sorusunun beklenen cevabı (yanlışta gösterilir). */
export function expectedDe(w: DeStudyWord, direction: DeQuizDirection): string {
  return direction === "tr_de" ? displayLemma(w) : w.meanings.map((m) => m.text).join(", ");
}

/**
 * Grup sınavı / yazılı tekrar cevabı (DE_SPEC 7):
 * - TR→DE: Almanca kural (umlaut, büyük harf, artikel). Kabul listesi itirazla genişler.
 * - DE→TR: Türkçe normalleştirme (SPEC 5.6).
 */
export function gradeDe(w: DeStudyWord, direction: DeQuizDirection, answer: string, requireArticle: boolean): DeGrade {
  if (direction === "de_tr") {
    const r = checkAnswer(answer, [...w.meanings.map((m) => m.text), ...w.acceptedTr], "tr").result;
    return { result: r === "unsure" ? "wrong" : r };
  }
  const articles = articlesOf(w);
  const accepted = [w.lemma, ...w.acceptedDe];
  return checkGermanAnswer(answer, accepted, {
    noun: w.pos === "noun",
    ...(articles.length > 0 ? { articles, requireArticle } : {}),
  });
}

/** İtiraz edilen cevabı ilgili yönün kabul listesine ekler (yalnızca kelime kısmı). */
export function withDeAppeal(w: DeStudyWord, direction: DeQuizDirection, answer: string): DeStudyWord {
  const trimmed = answer.trim();
  // TR→DE: baştaki artikel kabul listesine yazılmaz (cevap kontrolü artikeli ayrıca denetler).
  const value = direction === "tr_de" ? trimmed.replace(/^(der|die|das)\s+/i, "").trim() : trimmed;
  if (!value) return w;
  if (direction === "de_tr") return w.acceptedTr.includes(value) ? w : { ...w, acceptedTr: [...w.acceptedTr, value] };
  return w.acceptedDe.includes(value) ? w : { ...w, acceptedDe: [...w.acceptedDe, value] };
}

/** TTS için okunacak metin: isimde artikelle. */
export function speechText(w: Pick<DeStudyWord, "pos" | "genders" | "pluralOnly" | "lemma">): string {
  return displayLemma(w);
}
