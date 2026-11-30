import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  cacheKey,
  checkUpload,
  detectFormat,
  isFinished,
  isIncompleteUpload,
  MAX_LOCAL_BOOK_BYTES,
  MAX_SERVER_BOOK_BYTES,
  parseProgress,
  storagePath,
  titleFromFileName,
} from "./books";
import {
  checkGutendexBook,
  displayName,
  isPublicDomainInTurkey,
  looksLikeEpub,
  parseGutenbergId,
  parseGutenbergRdf,
} from "./gutenberg";
import { BOOK_SUGGESTIONS, sortSuggestions } from "./suggestions";

describe("kitap yükleme kuralları (SPEC 3, 8.1)", () => {
  it("yalnızca EPUB ve PDF", () => {
    expect(detectFormat("a.EPUB", "")).toBe("epub");
    expect(detectFormat("a", "application/pdf")).toBe("pdf");
    expect(checkUpload({ name: "a.mobi", type: "", size: 10 }, false)).toEqual({ ok: false, error: "format" });
  });

  it("sunucuya 50 MB, yalnızca bu cihazda 200 MB", () => {
    const big = MAX_SERVER_BOOK_BYTES + 1;
    expect(checkUpload({ name: "a.epub", type: "", size: big }, false)).toEqual({ ok: false, error: "size" });
    expect(checkUpload({ name: "a.epub", type: "", size: big }, true)).toEqual({ ok: true, format: "epub" });
    expect(checkUpload({ name: "a.pdf", type: "", size: MAX_LOCAL_BOOK_BYTES + 1 }, true)).toEqual({ ok: false, error: "size" });
    expect(checkUpload({ name: "a.pdf", type: "", size: 0 }, false)).toEqual({ ok: false, error: "empty" });
  });

  it("Storage yolu kullanıcı klasöründe", () => {
    expect(storagePath("u1", "b1", "pdf")).toBe("u1/b1.pdf");
  });

  it("dosya adından başlık", () => {
    expect(titleFromFileName("the_time_machine.epub")).toBe("the time machine");
  });

  it("yarım kalmış yükleme: sunucu kitabı ve dosya yolu yok", () => {
    expect(isIncompleteUpload({ local_only: false, storage_path: null })).toBe(true);
    expect(isIncompleteUpload({ local_only: true, storage_path: null })).toBe(false);
    expect(isIncompleteUpload({ local_only: false, storage_path: "u/b.epub" })).toBe(false);
  });

  it("önbellek anahtarı kitap id + boyut (dosya değişirse değişir)", () => {
    expect(cacheKey("b1", 10)).not.toBe(cacheKey("b1", 11));
  });

  it("konum ayrıştırma ve %98 kuralı", () => {
    expect(parseProgress({ fraction: 0.5, cfi: "epubcfi(/6/4)" })).toEqual({ fraction: 0.5, cfi: "epubcfi(/6/4)" });
    expect(parseProgress({ fraction: 2 })).toBeNull();
    expect(isFinished(0.979)).toBe(false);
    expect(isFinished(0.98)).toBe(true);
  });
});

describe("Gutenberg (SPEC 8.1)", () => {
  const book = {
    id: 11,
    title: "Alice's Adventures in Wonderland",
    authors: [{ name: "Carroll, Lewis", death_year: 1898 }],
    translators: [],
    languages: ["en"],
    copyright: false,
    formats: { "application/epub+zip": "https://www.gutenberg.org/ebooks/11.epub3.images" },
  };

  it("numara ya da adres", () => {
    expect(parseGutenbergId(" 11 ")).toBe(11);
    expect(parseGutenbergId("https://www.gutenberg.org/ebooks/1661")).toBe(1661);
    expect(parseGutenbergId("abc")).toBeNull();
    expect(parseGutenbergId("0")).toBeNull();
  });

  it("Türkiye'de 70 yıl: ölüm yılı + 70 < bu yıl", () => {
    expect(isPublicDomainInTurkey([1955], 2026)).toBe(true);
    expect(isPublicDomainInTurkey([1956], 2026)).toBe(false);
    expect(isPublicDomainInTurkey([null], 2026)).toBe(false);
    expect(isPublicDomainInTurkey([], 2026)).toBe(false);
  });

  it("uygun kitap: önce resimsiz EPUB", () => {
    const res = checkGutendexBook(book, 2026);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.info.author).toBe("Lewis Carroll");
      expect(res.info.epubUrls[0]).toBe("https://www.gutenberg.org/ebooks/11.epub.noimages");
      expect(res.info.epubUrls[1]).toBe("https://gutenberg.pglaf.org/cache/epub/11/pg11.epub");
    }
  });

  it("telif, dil ve EPUB kontrolleri; çevirmen de sayılır", () => {
    expect(checkGutendexBook({ ...book, copyright: true }, 2026)).toEqual({ ok: false, error: "copyright" });
    expect(checkGutendexBook({ ...book, translators: [{ name: "X", death_year: 1990 }] }, 2026)).toEqual({
      ok: false,
      error: "copyright",
    });
    expect(checkGutendexBook({ ...book, languages: ["fr"] }, 2026)).toEqual({ ok: false, error: "language" });
    expect(checkGutendexBook({ ...book, formats: {} }, 2026)).toEqual({ ok: false, error: "no_epub" });
    expect(checkGutendexBook({ detail: "Not found." }, 2026)).toEqual({ ok: false, error: "not_found" });
  });

  it("ad biçimi ve ZIP imzası", () => {
    expect(displayName("Grimm, Jacob")).toBe("Jacob Grimm");
    expect(displayName("Aesop")).toBe("Aesop");
    expect(looksLikeEpub(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0]))).toBe(true);
    expect(looksLikeEpub(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0]))).toBe(false);
  });
});

describe("öneri listesi (SPEC 8.1)", () => {
  it("bütün yazarlar Türkiye'de de telifsiz, ID'ler tekil", () => {
    const ids = BOOK_SUGGESTIONS.map((b) => b.gutenbergId);
    expect(new Set(ids).size).toBe(ids.length);
    for (const b of BOOK_SUGGESTIONS) expect(isPublicDomainInTurkey([b.deathYear], 2026), b.title).toBe(true);
  });

  it("seviyeye yakın olan önce, aynı uzaklıkta kolay olan önce", () => {
    const sorted = sortSuggestions("B1");
    expect(sorted[0]?.cefr).toBe("B1");
    const firstNonB1 = sorted.find((s) => s.cefr !== "B1");
    expect(firstNonB1?.cefr).toBe("A2");
    expect(sortSuggestions("A2")[0]?.cefr).toBe("A2");
  });
});

describe("Gutenberg RDF (Gutendex yanıt vermediğinde)", () => {
  const xml = readFileSync(join(__dirname, "__fixtures__", "pg11.rdf"), "utf8");

  it("başlık, yazar ölüm yılı, dil ve telif durumu", () => {
    const book = parseGutenbergRdf(xml, 11);
    expect(book).toMatchObject({
      id: 11,
      title: "Alice's Adventures in Wonderland",
      authors: [{ name: "Carroll, Lewis", death_year: 1898 }],
      languages: ["en"],
      copyright: false,
    });
    const res = checkGutendexBook(book, 2026);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.info.epubUrls).toContain("https://gutenberg.pglaf.org/cache/epub/11/pg11.epub");
  });

  it("ABD'de telifli ya da çevirmeni yakın tarihte ölmüş kitap reddedilir", () => {
    const copyrighted = xml.replace("Public domain in the USA.", "Copyrighted.");
    expect(checkGutendexBook(parseGutenbergRdf(copyrighted, 11), 2026)).toEqual({ ok: false, error: "copyright" });
    const translated = xml.replace(
      "</dcterms:creator>",
      "</dcterms:creator><marcrel:trl><pgterms:agent><pgterms:name>T, X</pgterms:name><pgterms:deathdate>1990</pgterms:deathdate></pgterms:agent></marcrel:trl>",
    );
    expect(checkGutendexBook(parseGutenbergRdf(translated, 11), 2026)).toEqual({ ok: false, error: "copyright" });
    expect(parseGutenbergRdf("<rdf></rdf>", 1)).toBeNull();
  });
});
