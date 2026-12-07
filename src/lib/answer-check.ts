import { damerauLevenshtein } from "@/lib/text/damerau-levenshtein";

// Cevap kontrol kuralları (SPEC 5.6). Saf fonksiyonlar; istemcide ve sunucuda aynı sonucu verir.

export type AnswerLang = "en" | "tr";
export type AnswerResult = "correct" | "almost" | "wrong" | "unsure";

/** "Neredeyse" için en az harf sayısı (SPEC 5.6: 5 ve daha uzun). */
export const ALMOST_MIN_LETTERS = 5;

const PUNCTUATION = /[\p{P}\p{S}]/gu;

function stripLeading(text: string, words: readonly string[]): string {
  for (const w of words) {
    const prefix = `${w} `;
    if (text.startsWith(prefix) && text.length > prefix.length) return text.slice(prefix.length);
  }
  return text;
}

/**
 * Karşılaştırma için metni normalize eder:
 * - küçük harf (Türkçede toLocaleLowerCase('tr'): I→ı, İ→i)
 * - Türkçede parantez içleri atılır ("yüz (sayı)" → "yüz", "(fiil) sürmek" → "sürmek")
 * - noktalama atılır, boşluklar sadeleşir
 * - İngilizcede baştaki "to" ve "a / an / the", Türkçede baştaki "bir" yok sayılır
 */
export function normalizeAnswer(text: string, lang: AnswerLang): string {
  let s = lang === "tr" ? text.toLocaleLowerCase("tr") : text.toLocaleLowerCase("en");
  if (lang === "tr") s = s.replace(/\([^)]*\)/g, " ");
  s = s.replace(PUNCTUATION, " ").replace(/\s+/g, " ").trim();
  if (lang === "en") {
    s = stripLeading(s, ["to"]);
    s = stripLeading(s, ["a", "an", "the"]);
  } else {
    s = stripLeading(s, ["bir"]);
  }
  return s;
}

const letterCount = (s: string) => s.replace(/\s/g, "").length;

export type CheckResult = {
  result: AnswerResult;
  /** Eşleşen kabul edilen cevap (normalize edilmiş) */
  matched?: string;
};

/**
 * Cevabı kabul edilen cevaplarla karşılaştırır.
 * - correct: normalize edilmiş hâlleri birebir aynı
 * - almost: beklenen cevap 5+ harf ve Damerau-Levenshtein mesafesi 1 (doğru sayılır, yazım uyarısı)
 * - unsure: eşleşme yok ve yapay zekâ açık (sınav sonunda yapay zekâya sorulur)
 * - wrong: eşleşme yok ve yapay zekâ kapalı
 */
export function checkAnswer(
  answer: string,
  accepted: readonly string[],
  lang: AnswerLang,
  options: { aiEnabled: boolean } = { aiEnabled: false },
): CheckResult {
  const given = normalizeAnswer(answer, lang);
  if (given.length === 0) return { result: "wrong" };

  const candidates = [...new Set(accepted.map((a) => normalizeAnswer(a, lang)).filter((a) => a.length > 0))];

  const exact = candidates.find((c) => c === given);
  if (exact) return { result: "correct", matched: exact };

  const close = candidates.find(
    (c) => letterCount(c) >= ALMOST_MIN_LETTERS && damerauLevenshtein(given, c) === 1,
  );
  if (close) return { result: "almost", matched: close };

  return { result: options.aiEnabled ? "unsure" : "wrong" };
}

/** Sınavda doğru sayılan sonuçlar (neredeyse de doğru sayılır). */
export function isPassing(result: AnswerResult): boolean {
  return result === "correct" || result === "almost";
}

// ---------------------------------------------------------------------------
// Almanca (docs/DE_SPEC.md 7)
// ---------------------------------------------------------------------------

/** Almanca kontrolün ek bilgisi: neden "neredeyse" ya da "yanlış". */
export type GermanWarning = "capital" | "spelling" | "article_missing" | "article_wrong";

export type GermanCheck = {
  result: Exclude<AnswerResult, "unsure">;
  warning?: GermanWarning;
  /** Artikel yanlış/eksikse doğru artikel(ler) */
  articles?: string[];
};

export const GERMAN_ARTICLES = ["der", "die", "das"] as const;

/**
 * Almanca karşılaştırma biçimi: küçük harf, ä→ae, ö→oe, ü→ue, ß→ss, noktalama atılır, boşluk sadeleşir.
 * İki taraf da katlanır: "Strasse" = "Straße", "Mueller" = "Müller".
 */
export function foldGerman(text: string): string {
  return text
    .toLocaleLowerCase("de")
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(PUNCTUATION, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function splitArticle(text: string): { article: string | null; rest: string } {
  const trimmed = text.trim().replace(/\s+/g, " ");
  const [first, ...rest] = trimmed.split(" ");
  const lower = (first ?? "").toLocaleLowerCase("de");
  if (rest.length > 0 && (GERMAN_ARTICLES as readonly string[]).includes(lower)) {
    return { article: lower, rest: rest.join(" ") };
  }
  return { article: null, rest: trimmed };
}

const startsUpper = (s: string) => {
  const c = s.trim().charAt(0);
  return c !== "" && c === c.toLocaleUpperCase("de") && c !== c.toLocaleLowerCase("de");
};

export type GermanCheckOptions = {
  /** İsim mi (büyük harf kuralı ve artikel) */
  noun: boolean;
  /** Geçerli artikeller (isimde); verilmezse artikel ayrıştırılmaz */
  articles?: readonly string[];
  /** Artikel zorunlu mu (DE_SPEC 4 `de_require_article`) */
  requireArticle?: boolean;
  /** Yazım toleransı (DL 1 = neredeyse). Alıştırmalarda kapalı: tek harf kişi/çoğul ekini değiştirir (DE_SPEC 7). */
  tolerance?: boolean;
};

/**
 * Almanca cevabı kontrol eder (DE_SPEC 7):
 * 1. Umlaut katlama (iki taraf), büyük/küçük harf farkı yanlış yapmaz.
 * 2. İsimde artikel: yazıldıysa doğruluğu denetlenir (yazım toleransı yok); zorunluysa eksik artikel yanlış.
 * 3. İsimde büyük harf eksikse "neredeyse" + uyarı.
 * 4. 5+ harfli beklenen cevapta Damerau-Levenshtein 1 = "neredeyse".
 */
export function checkGermanAnswer(answer: string, expected: readonly string[], options: GermanCheckOptions): GermanCheck {
  const articles = options.articles ?? null;
  const { article, rest } = articles ? splitArticle(answer) : { article: null, rest: answer.trim() };
  const given = foldGerman(rest);
  if (given.length === 0) return { result: "wrong" };

  if (articles) {
    if (article !== null && !articles.includes(article)) {
      return { result: "wrong", warning: "article_wrong", articles: [...articles] };
    }
    if (article === null && options.requireArticle) {
      return { result: "wrong", warning: "article_missing", articles: [...articles] };
    }
  }

  const candidates = [...new Set(expected.map(foldGerman).filter((e) => e.length > 0))];
  if (candidates.includes(given)) {
    if (options.noun && !startsUpper(rest)) return { result: "almost", warning: "capital" };
    return { result: "correct" };
  }
  if (options.tolerance === false) return { result: "wrong" };
  const close = candidates.find((c) => letterCount(c) >= ALMOST_MIN_LETTERS && damerauLevenshtein(given, c) === 1);
  if (close) return { result: "almost", warning: "spelling" };
  return { result: "wrong" };
}
