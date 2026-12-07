/**
 * Almanca veri hattı, adım 3: kelime bankasını derler (DE_SPEC 3).
 *
 *   npx tsx scripts/de-assemble.ts
 *
 * Girdi:
 *   data/de/candidates.json  scripts/de-build.ts çıktısı (Wiktionary dilbilgisi + Türkçe çeviri adayları)
 *   data/de/authored.json    Claude yazımı: yalnızca Türkçe anlamlar ve özgün örnek cümle (dilbilgisi YOK)
 * Çıktı: data/de/words.json
 *
 * Dilbilgisi alanları ve biçimler candidates.json'dan kopyalanır, elle yazılmaz. Anlamın kaynağı otomatik belirlenir:
 * KAIKKI-DE Türkçe çevirilerinde geçiyorsa "wiktionary", geçmiyorsa "claude" (CLAUDE-TR).
 * Doğrulanmamış (ok = false) aday bankaya girmez; betik hangi lemmaların atlandığını yazar.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { type DeWord, deWordsFileSchema, wordProblems } from "@/lib/de/content";
import { POS_MAP } from "./de-raw";

const ROOT = process.cwd();
const CANDIDATES = path.join(ROOT, "data", "de", "candidates.json");
const AUTHORED = path.join(ROOT, "data", "de", "authored.json");
const OUT = path.join(ROOT, "data", "de", "words.json");

/** İlk bu kadar kelime A1, kalanı A2 (tahmini; DE_SPEC 3). */
export const A1_COUNT = 600;

const candidateSchema = z.object({
  rank: z.number(),
  lemma: z.string(),
  score: z.number(),
  topic: z.string().nullable(),
  options: z.array(
    z.object({
      pos: z.string(),
      ok: z.boolean(),
      problems: z.array(z.string()),
      grammar: z.object({
        genders: z.array(z.enum(["m", "f", "n"])).optional(),
        plural: z.array(z.string()).optional(),
        plural_none: z.boolean().optional(),
        plural_only: z.boolean().optional(),
        present: z.record(z.string(), z.array(z.string())).optional(),
        preterite: z.array(z.string()).optional(),
        participle: z.array(z.string()).optional(),
        aux: z.array(z.enum(["haben", "sein"])).optional(),
      }),
      score: z.number(),
      tr_candidates: z.array(z.object({ word: z.string(), sense: z.string() })),
      forms: z.array(z.string()),
    }),
  ),
});
const candidatesFileSchema = z.object({ candidates: z.array(candidateSchema) });

/** Claude yazımı: lemma, POS (Wiktionary adı), 1–3 Türkçe anlam, özgün örnek ve Türkçesi. */
const authoredSchema = z.object({
  words: z.array(
    z.object({
      l: z.string(),
      p: z.string(),
      tr: z.array(z.string().min(1)).min(1).max(3),
      de: z.string().min(1),
      trx: z.string().min(1),
      /** İsteğe bağlı: kartta önce gösterilecek çoğul. Yalnızca kaynağın verdiği çoğullardan biri olabilir (sıra seçimi, yeni değer değil). */
      pl: z.string().optional(),
    }),
  ),
});

/** "(isim) ev" → "ev"; karşılaştırma için küçük harf, boşluk sadeleştirme. */
export function normalizeMeaning(text: string): string {
  return text
    .replace(/^\([^)]*\)\s*/u, "")
    .toLocaleLowerCase("tr")
    .replace(/\s+/g, " ")
    .trim();
}

/** Wiktionary çevirisini parçalar: "saç (auf dem Kopf), kıl (Bart)" → ["saç", "kıl"]. */
export function candidateParts(word: string): string[] {
  return word
    .replace(/\([^)]*\)/gu, " ")
    .split(/[,;/]/u)
    .map(normalizeMeaning)
    .filter(Boolean);
}

/**
 * Anlam Wiktionary çevirisinden mi geliyor? Almanca Wiktionary dökümünde aynı anlamın çevirileri
 * bazen boşlukla birleşik gelir ("ana anne"); tek kelimelik anlam bu parçaların kelimeleriyle de eşleşir.
 */
export function meaningOrigin(text: string, trCandidates: { word: string }[]): "wiktionary" | "claude" {
  const t = normalizeMeaning(text);
  const single = !t.includes(" ");
  return trCandidates.some((c) => candidateParts(c.word).some((part) => part === t || (single && part.split(" ").includes(t))))
    ? "wiktionary"
    : "claude";
}

/** Kaynağın verdiği çoğulları yeniden sıralar; seçilen çoğul kaynakta yoksa hata. */
export function orderPlurals(plurals: string[], first: string | undefined, lemma: string): string[] {
  if (!first) return plurals;
  if (!plurals.includes(first)) throw new Error(`${lemma}: "${first}" kaynaktaki çoğullar arasında yok (${plurals.join(", ")})`);
  return [first, ...plurals.filter((p) => p !== first)];
}

function main() {
  const { candidates } = candidatesFileSchema.parse(JSON.parse(readFileSync(CANDIDATES, "utf8")));
  const authored = authoredSchema.parse(JSON.parse(readFileSync(AUTHORED, "utf8"))).words;
  const byLemma = new Map(candidates.map((c) => [c.lemma, c]));

  const skipped: string[] = [];
  const seen = new Set<string>();
  const assembled: (Omit<DeWord, "rank" | "cefr"> & { score: number; candRank: number })[] = [];

  for (const a of authored) {
    if (seen.has(a.l)) {
      skipped.push(`${a.l}: iki kez yazılmış`);
      continue;
    }
    seen.add(a.l);
    const cand = byLemma.get(a.l);
    const opt = cand?.options.find((o) => o.pos === a.p);
    if (!cand || !opt) {
      skipped.push(`${a.l} (${a.p}): aday listesinde yok`);
      continue;
    }
    if (!opt.ok) {
      skipped.push(`${a.l} (${a.p}): DOĞRULANMADI — ${opt.problems.join("; ")}`);
      continue;
    }
    const pos = POS_MAP[a.p];
    const g = opt.grammar;
    const meanings = a.tr.map((text) => ({ text, origin: meaningOrigin(text, opt.tr_candidates) }));
    const sourceIds = new Set<DeWord["source_ids"][number]>(["KAIKKI-EN-DE", "KAIKKI-DE", "CLAUDE-EX"]);
    if (cand.score > 0) sourceIds.add("FREQ-OS2018");
    if (cand.topic) sourceIds.add("CLAUDE-TOPIC");
    if (meanings.some((m) => m.origin === "claude")) sourceIds.add("CLAUDE-TR");

    const word: Omit<DeWord, "rank" | "cefr"> & { score: number; candRank: number } = {
      lemma: a.l,
      pos,
      ...(pos === "noun" ? { genders: g.genders } : {}),
      ...(pos === "noun" && g.plural ? { plural: orderPlurals(g.plural, a.pl, a.l) } : {}),
      ...(pos === "noun" && g.plural_none ? { plural_none: true as const } : {}),
      ...(pos === "noun" && g.plural_only ? { plural_only: true as const } : {}),
      ...(pos === "verb"
        ? { present: g.present as DeWord["present"], preterite: g.preterite, participle: g.participle, aux: g.aux }
        : {}),
      tr_meanings: meanings,
      example_de: a.de,
      example_tr: a.trx,
      cefr_estimated: true,
      topic: cand.topic,
      forms: opt.forms,
      source_ids: [...sourceIds],
      score: cand.score,
      candRank: cand.rank,
    };
    assembled.push(word);
  }

  // Sıra: sıklık puanı (sıklık listesinde olmayan konu kelimeleri sona, aday sırasıyla).
  assembled.sort((x, y) => y.score - x.score || x.candRank - y.candRank);
  const words: DeWord[] = assembled.map((a, i) => {
    const w: Partial<typeof a> = { ...a };
    delete w.score;
    delete w.candRank;
    return { ...(w as Omit<DeWord, "rank" | "cefr">), rank: i + 1, cefr: i < A1_COUNT ? "A1" : "A2" };
  });

  const problems = words.flatMap((w) => wordProblems(w).map((p) => `${w.lemma}: ${p}`));
  const file = deWordsFileSchema.parse({
    source: "de_core",
    license:
      "CC BY-SA 4.0. Dilbilgisi ve Türkçe çeviriler: Wiktionary katkıcıları (kaikki.org / wiktextract). Sıklık: Hermit Dave, FrequencyWords (OpenSubtitles 2018). Örnek cümleler ve 'Claude çevirisi' işaretli anlamlar: özgün. Bkz. docs/DE_SOURCES.md.",
    words,
  });
  writeFileSync(OUT, `${JSON.stringify(file, null, 1)}\n`);

  console.log(`Banka: ${words.length} kelime (A1 ${Math.min(words.length, A1_COUNT)}, A2 ${Math.max(0, words.length - A1_COUNT)}).`);
  const claudeMeanings = words.flatMap((w) => w.tr_meanings).filter((m) => m.origin === "claude").length;
  console.log(`Anlam: ${words.flatMap((w) => w.tr_meanings).length}, Claude çevirisi: ${claudeMeanings}.`);
  if (skipped.length) console.log(`Atlanan ${skipped.length}:\n  ${skipped.join("\n  ")}`);
  if (problems.length) {
    console.error(`Kural sorunu ${problems.length}:\n  ${problems.join("\n  ")}`);
    process.exit(1);
  }
}

main();
