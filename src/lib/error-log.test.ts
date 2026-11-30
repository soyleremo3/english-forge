import { describe, expect, it } from "vitest";
import {
  categoryCounts,
  type ErrorEntry,
  errorKey,
  parseCategoryFilter,
  toLogItems,
  toLogItemsFromText,
  topCategories,
} from "./error-log";

const entry = (over: Partial<ErrorEntry>): ErrorEntry => ({
  id: 1,
  source: "sentence",
  original: "a apple",
  corrected: "an apple",
  category: "article",
  ruleTr: "Sesli harften önce an.",
  example: null,
  exampleCorrected: null,
  timesSeen: 1,
  lastSeen: "2026-11-30T10:00:00Z",
  ...over,
});

describe("errorKey (veritabanındaki norm_key ile aynı kural)", () => {
  it("büyük/küçük harf ve baş/son boşluk aynı hatayı değiştirmez", () => {
    expect(errorKey({ category: "article", original: " A apple ", corrected: "an Apple" })).toBe(
      errorKey({ category: "article", original: "a apple", corrected: "an apple" }),
    );
    expect(errorKey({ category: "other", original: "a apple", corrected: "an apple" })).not.toBe(
      errorKey({ category: "article", original: "a apple", corrected: "an apple" }),
    );
  });
});

describe("toLogItems", () => {
  it("geçtiği cümleyi ekler; boş ya da değişmeyen hatayı atar", () => {
    const items = toLogItems(
      [
        { original: "a apple", corrected: "an apple", category: "article", rule_tr: "r" },
        { original: " ", corrected: "x", category: "other", rule_tr: "r" },
        { original: "same ", corrected: "same", category: "spelling", rule_tr: "r" },
      ],
      "I eat a apple.",
      "I eat an apple.",
    );
    expect(items).toEqual([
      {
        original: "a apple",
        corrected: "an apple",
        category: "article",
        rule_tr: "r",
        example: "I eat a apple.",
        example_corrected: "I eat an apple.",
      },
    ]);
  });
});

describe("toLogItemsFromText (günlük yazı)", () => {
  it("hatanın geçtiği cümleyi ve düzeltilmiş halini ekler", () => {
    const text = "Today was nice. I ate a apple at school!\nThen we played.";
    const [item] = toLogItemsFromText([{ original: "a apple", corrected: "an apple", category: "article", rule_tr: "r" }], text);
    expect(item).toMatchObject({ example: "I ate a apple at school!", example_corrected: "I ate an apple at school!" });
    const [none] = toLogItemsFromText([{ original: "xyz", corrected: "abc", category: "other", rule_tr: "r" }], text);
    expect(none?.example).toBeNull();
  });
});

describe("kategoriler", () => {
  const entries = [
    entry({ id: 1, category: "tense", timesSeen: 1 }),
    entry({ id: 2, category: "article", timesSeen: 4 }),
    entry({ id: 3, category: "tense", timesSeen: 2 }),
    entry({ id: 4, category: "spelling", timesSeen: 1 }),
    entry({ id: 5, category: "preposition", timesSeen: 1 }),
  ];

  it("toplam görülme sayısına göre sıralı sayılar", () => {
    expect(categoryCounts(entries)).toEqual([
      { category: "article", count: 1, seen: 4 },
      { category: "tense", count: 2, seen: 3 },
      { category: "preposition", count: 1, seen: 1 },
      { category: "spelling", count: 1, seen: 1 },
    ]);
  });

  it("en sık 3 kategori", () => {
    expect(topCategories(entries)).toEqual(["article", "tense", "preposition"]);
  });

  it("URL filtresi: geçersiz kategori filtre değildir", () => {
    expect(parseCategoryFilter("word choice")).toBe("word choice");
    expect(parseCategoryFilter(["tense", "x"])).toBe("tense");
    expect(parseCategoryFilter("drop table")).toBeNull();
    expect(parseCategoryFilter(undefined)).toBeNull();
  });
});
