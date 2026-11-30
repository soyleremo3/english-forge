import type { CEFR_OPTIONS } from "@/lib/settings";

// Kitap önerileri (SPEC 8.1): seviyeye göre telifsiz kısa öyküler, masallar ve kısa romanlar.
// Yalnızca ölümünün üzerinden 70 yıldan fazla geçmiş yazarlar (Türkiye'de de telifsiz).
// Gutenberg ID'leri Gutenberg RDF kayıtlarından doğrulandı (scripts/verify-book-suggestions.ts; 2026-11-30).
// Kapsama burada gösterilmez; içe aktarınca hesaplanır.

export type SuggestionKind = "tale" | "story" | "novella";
type Cefr = (typeof CEFR_OPTIONS)[number];

export type BookSuggestion = {
  gutenbergId: number;
  title: string;
  author: string;
  /** Yazarın (ve varsa çevirmenin) en geç ölüm yılı */
  deathYear: number;
  kind: SuggestionKind;
  cefr: Cefr;
};

export const BOOK_SUGGESTIONS: readonly BookSuggestion[] = [
  { gutenbergId: 14838, title: "The Tale of Peter Rabbit", author: "Beatrix Potter", deathYear: 1943, kind: "tale", cefr: "A2" },
  { gutenbergId: 14407, title: "The Tale of Benjamin Bunny", author: "Beatrix Potter", deathYear: 1943, kind: "tale", cefr: "A2" },
  { gutenbergId: 2591, title: "Grimms' Fairy Tales", author: "Jacob Grimm, Wilhelm Grimm", deathYear: 1863, kind: "tale", cefr: "B1" },
  { gutenbergId: 902, title: "The Happy Prince and Other Tales", author: "Oscar Wilde", deathYear: 1900, kind: "tale", cefr: "B1" },
  { gutenbergId: 55, title: "The Wonderful Wizard of Oz", author: "L. Frank Baum", deathYear: 1919, kind: "novella", cefr: "B1" },
  { gutenbergId: 2781, title: "Just So Stories", author: "Rudyard Kipling", deathYear: 1936, kind: "tale", cefr: "B1" },
  { gutenbergId: 11, title: "Alice's Adventures in Wonderland", author: "Lewis Carroll", deathYear: 1898, kind: "novella", cefr: "B1" },
  { gutenbergId: 16, title: "Peter Pan", author: "J. M. Barrie", deathYear: 1937, kind: "novella", cefr: "B1" },
  { gutenbergId: 7256, title: "The Gift of the Magi", author: "O. Henry", deathYear: 1910, kind: "story", cefr: "B1" },
  { gutenbergId: 271, title: "Black Beauty", author: "Anna Sewell", deathYear: 1878, kind: "novella", cefr: "B1" },
  { gutenbergId: 46, title: "A Christmas Carol", author: "Charles Dickens", deathYear: 1870, kind: "novella", cefr: "B2" },
  { gutenbergId: 215, title: "The Call of the Wild", author: "Jack London", deathYear: 1916, kind: "novella", cefr: "B2" },
  { gutenbergId: 35, title: "The Time Machine", author: "H. G. Wells", deathYear: 1946, kind: "novella", cefr: "B2" },
  { gutenbergId: 43, title: "The Strange Case of Dr. Jekyll and Mr. Hyde", author: "Robert Louis Stevenson", deathYear: 1894, kind: "novella", cefr: "B2" },
  { gutenbergId: 1661, title: "The Adventures of Sherlock Holmes", author: "Arthur Conan Doyle", deathYear: 1930, kind: "story", cefr: "B2" },
];

const ORDER: readonly Cefr[] = ["A1", "A2", "B1", "B2", "C1", "C2"];

/** Kullanıcının seviyesine yakın olanlar önce (aynı uzaklıkta kolay olan önce), sonra listedeki sıra. */
export function sortSuggestions(cefr: Cefr, list: readonly BookSuggestion[] = BOOK_SUGGESTIONS): BookSuggestion[] {
  const level = ORDER.indexOf(cefr);
  const score = (s: BookSuggestion) => {
    const d = ORDER.indexOf(s.cefr) - level;
    return d > 0 ? d * 2 + 1 : -d * 2;
  };
  return list
    .map((s, i) => ({ s, i }))
    .sort((a, b) => score(a.s) - score(b.s) || a.i - b.i)
    .map((x) => x.s);
}
