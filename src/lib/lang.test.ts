import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isStudyLang, parseStudyLang } from "./lang";

/**
 * Dil sızıntısı kuralı (docs/DE_SPEC.md 2, 14): kelime ve kart OKUYAN her sorgu dile göre ayrılır.
 * Bu test kaynak kodu tarar: `.from("user_words")` ya da `.from("words")` ile başlayan ve `.select(` içeren
 * her zincirde `.eq("lang", …)` bulunmalı; `user_words!inner` gömen `review_logs` okumalarında `"user_words.lang"`.
 * Yazmalar (insert/upsert/update/delete) id ya da word_id ile yapıldığından dil filtresi gerekmez.
 */

const ROOT = path.resolve(__dirname, "..");

/** Dil filtresi gerekmeyen okumalar ve nedeni. */
const ALLOWED: Record<string, string> = {
  "app/api/cron/keepalive/route.ts": "yalnızca veritabanını uyandırır (select id limit 1)",
  "lib/data-export.ts": "kullanıcının kendi eklediği bütün kelimeler, her dilde dışa aktarılır",
};

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full));
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.(ts|tsx)$/.test(name) && !name.endsWith("database.types.ts")) out.push(full);
  }
  return out;
}

type Chain = { file: string; line: number; table: string; text: string };

function chains(file: string, text: string): Chain[] {
  const out: Chain[] = [];
  const re = /\.from\("(user_words|words|review_logs)"\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const start = m.index + m[0].length;
    const ends = [text.indexOf(";", start), text.indexOf(".from(", start)].filter((i) => i !== -1);
    const end = ends.length ? Math.min(...ends) : text.length;
    out.push({
      file,
      line: text.slice(0, m.index).split("\n").length,
      table: m[1],
      text: text.slice(start, end),
    });
  }
  return out;
}

const isRead = (c: Chain) => c.text.includes(".select(") && !/\.(insert|upsert|update|delete)\(/.test(c.text);

describe("dil yardımcıları", () => {
  it("yalnızca en ve de geçerli; bilinmeyen değer İngilizceye düşer", () => {
    expect(isStudyLang("en")).toBe(true);
    expect(isStudyLang("de")).toBe(true);
    expect(isStudyLang("fr")).toBe(false);
    expect(parseStudyLang("de")).toBe("de");
    expect(parseStudyLang(undefined)).toBe("en");
    expect(parseStudyLang("DE")).toBe("en");
  });
});

describe("dil sızıntısı: kelime okuyan sorgular dile göre ayrılır", () => {
  const all = sourceFiles(ROOT).flatMap((f) => chains(path.relative(ROOT, f).replaceAll("\\", "/"), readFileSync(f, "utf8")));

  it("taranacak sorgu bulunur (tarayıcı çalışıyor)", () => {
    expect(all.filter((c) => c.table !== "review_logs" && isRead(c)).length).toBeGreaterThan(25);
  });

  it("words ve user_words okumalarında .eq(\"lang\", …) var", () => {
    const missing = all
      .filter((c) => c.table !== "review_logs" && isRead(c) && !(c.file in ALLOWED))
      .filter((c) => !/\.eq\("lang",/.test(c.text))
      .map((c) => `${c.file}:${c.line}`);
    expect(missing).toEqual([]);
  });

  it("user_words gömen review_logs okumalarında user_words.lang filtresi var", () => {
    const missing = all
      .filter((c) => c.table === "review_logs" && isRead(c) && c.text.includes("user_words!inner"))
      .filter((c) => !c.text.includes('"user_words.lang"'))
      .map((c) => `${c.file}:${c.line}`);
    expect(missing).toEqual([]);
  });

  it("İngilizce dosyalarda next_fresh_words ve search_words Almanca istemez", () => {
    const bad: string[] = [];
    for (const f of sourceFiles(ROOT)) {
      const rel = path.relative(ROOT, f).replaceAll("\\", "/");
      if (rel.startsWith("lib/de/") || rel.startsWith("app/(app)/german/")) continue;
      const text = readFileSync(f, "utf8");
      for (const m of text.matchAll(/rpc\("(next_fresh_words|search_words)"[^)]*\)/g)) {
        if (/p_lang:\s*"de"/.test(m[0])) bad.push(`${rel}: ${m[1]}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("hata defterinde Almanca kaynak İngilizce alıştırmaya ve hata tekrarı görevine girmez", () => {
    const practice = readFileSync(path.join(ROOT, "lib/error-practice-server.ts"), "utf8");
    const topics = readFileSync(path.join(ROOT, "lib/videos/topics-server.ts"), "utf8");
    const days = readFileSync(path.join(ROOT, "lib/study-days.ts"), "utf8");
    expect(practice).toMatch(/excludeSources: NON_ENGLISH_ERROR_SOURCES/);
    expect(topics).toMatch(/excludeSources: NON_ENGLISH_ERROR_SOURCES/);
    expect(days).toMatch(/\.neq\("source", "german"\)/);
  });
});
