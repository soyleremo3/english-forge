import { describe, expect, it } from "vitest";
import {
  addedSince,
  addUnique,
  bankQueryToParams,
  bankStatus,
  csvCell,
  type ExportRow,
  meaningsOf,
  parseAlternative,
  parseBankQuery,
  parseMeaningsInput,
  toAnkiTsv,
  toCsv,
  toSearchPattern,
  tsvCell,
} from "./word-bank";

describe("parseBankQuery", () => {
  it("varsayılanlar", () => {
    expect(parseBankQuery({})).toEqual({
      q: "",
      status: undefined,
      source: undefined,
      cefr: undefined,
      added: "all",
      sort: "alpha",
      view: "list",
      page: 1,
    });
  });

  it("geçerli değerleri alır, bozukları yok sayar", () => {
    const q = parseBankQuery({ q: " koş ", status: "mature", source: "xx", cefr: "B1", sort: "date", page: "3" });
    expect(q).toMatchObject({ q: "koş", status: "mature", source: undefined, cefr: "B1", sort: "date", page: 3 });
    expect(parseBankQuery({ page: "-2", view: "grid", added: "9" })).toMatchObject({ page: 1, view: "list", added: "all" });
  });

  it("dizi parametrelerde ilkini alır", () => {
    expect(parseBankQuery({ q: ["run", "x"] }).q).toBe("run");
  });

  it("URL'ye yalnızca varsayılan olmayanları yazar", () => {
    const q = parseBankQuery({ q: "run", sort: "difficulty", page: "2" });
    expect(bankQueryToParams(q).toString()).toBe("q=run&sort=difficulty&page=2");
    expect(bankQueryToParams(q, { page: 1 }).toString()).toBe("q=run&sort=difficulty");
  });
});

describe("toSearchPattern", () => {
  it("Türkçe küçük harf ve joker kaçışı", () => {
    expect(toSearchPattern("  İYİ  ")).toBe("iyi");
    expect(toSearchPattern("IŞIK")).toBe("ışık");
    expect(toSearchPattern("50%_a\\b")).toBe("50\\%\\_a\\\\b");
    expect(toSearchPattern("   ")).toBeNull();
  });
});

describe("addedSince", () => {
  it("son 7 ve 30 gün bugünü de sayar", () => {
    expect(addedSince("7", "2026-11-29")).toBe("2026-11-23");
    expect(addedSince("30", "2026-11-29")).toBe("2026-10-31");
    expect(addedSince("all", "2026-11-29")).toBeNull();
  });
});

describe("bankStatus", () => {
  it("durumları türetir", () => {
    expect(bankStatus(null)).toBe("new");
    expect(bankStatus({ status: "new", scheduled_days: 0 })).toBe("new");
    expect(bankStatus({ status: "learning", scheduled_days: 1 })).toBe("learning");
    expect(bankStatus({ status: "review", scheduled_days: 20 })).toBe("review");
    expect(bankStatus({ status: "review", scheduled_days: 21 })).toBe("mature");
    expect(bankStatus({ status: "known", scheduled_days: 0 })).toBe("known");
    expect(bankStatus({ status: "suspended", scheduled_days: 5 })).toBe("suspended");
  });
});

describe("anlam ve alternatif girişi", () => {
  it("özel anlam varsa onu gösterir", () => {
    expect(meaningsOf({ tr_meanings: ["koşmak"], custom_tr: ["koşmak", "yönetmek"] })).toEqual(["koşmak", "yönetmek"]);
    expect(meaningsOf({ tr_meanings: ["koşmak"], custom_tr: [] })).toEqual(["koşmak"]);
    expect(meaningsOf({ tr_meanings: ["koşmak"], custom_tr: null })).toEqual(["koşmak"]);
  });

  it("anlamları ayırır, tekrarları atar, 1–3 sınırı", () => {
    expect(parseMeaningsInput("koşmak, yönetmek; Koşmak\n işletmek ")).toEqual(["koşmak", "yönetmek", "işletmek"]);
    expect(parseMeaningsInput(" , ")).toBeNull();
    expect(parseMeaningsInput("a, b, c, d")).toBeNull();
    expect(parseMeaningsInput("x".repeat(61))).toBeNull();
  });

  it("alternatif yalnızca İngilizce harfler", () => {
    expect(parseAlternative("  Colour ")).toBe("colour");
    expect(parseAlternative("look after")).toBe("look after");
    expect(parseAlternative("renk")).toBe("renk");
    expect(parseAlternative("rényi")).toBeNull();
    expect(parseAlternative("1abc")).toBeNull();
    expect(parseAlternative("")).toBeNull();
  });

  it("addUnique büyük/küçük harf duyarsız", () => {
    expect(addUnique(["Hue"], "hue")).toEqual(["Hue"]);
    expect(addUnique(["hue"], "tint")).toEqual(["hue", "tint"]);
  });
});

const row: ExportRow = {
  lemma: "run",
  pos: "verb",
  meanings: ["koşmak", "yönetmek"],
  status: "review",
  due: "2026-12-03T01:00:00.000Z",
  cefr: "A1",
  source: "ngsl",
  example_en: 'She said "run", then ran.',
  example_tr: "Koş dedi,\nsonra koştu.",
};

describe("CSV", () => {
  it("hücre kaçışı ve formül koruması", () => {
    expect(csvCell("plain")).toBe("plain");
    expect(csvCell('a "b", c')).toBe('"a ""b"", c"');
    expect(csvCell("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(csvCell(null)).toBe("");
  });

  it("başlık, BOM ve satırlar", () => {
    const csv = toCsv([row]);
    expect(csv.startsWith("﻿lemma,pos,tr_meanings,status,next_review")).toBe(true);
    const lines = csv.slice(1).split("\r\n");
    expect(lines[1]).toBe(
      'run,verb,koşmak; yönetmek,review,2026-12-03,A1,ngsl,"She said ""run"", then ran.","Koş dedi,\nsonra koştu."',
    );
  });
});

describe("Anki TSV", () => {
  it("sekme ve satır sonu temizliği", () => {
    expect(tsvCell("a\tb\nc")).toBe("a b c");
  });

  it("başlık satırları ve not", () => {
    const tsv = toAnkiTsv([row]).split("\n");
    expect(tsv.slice(0, 4)).toEqual([
      "#separator:tab",
      "#html:false",
      "#columns:Front\tBack\tExample\tTags",
      "#tags column:4",
    ]);
    expect(tsv[4].split("\t")).toEqual([
      "run",
      "koşmak; yönetmek",
      'She said "run", then ran. — Koş dedi, sonra koştu.',
      "englishforge ngsl A1",
    ]);
  });
});
