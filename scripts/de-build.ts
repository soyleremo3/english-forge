/**
 * Almanca veri hattı, adım 2: ham veriden aday listesi (DE_SPEC 3, 13).
 *
 *   npx tsx scripts/de-build.ts [--top 1450]
 *
 * Girdi: .cache/de/ (scripts/de-fetch.ts), data/de/topic-words.json (CLAUDE-TOPIC).
 * Çıktı: data/de/candidates.json — her aday: lemma, POS seçenekleri, iki kaynağın karşılaştırması (ok/problems),
 *        doğrulanmış dilbilgisi alanları, Türkçe çeviri adayları (KAIKKI-DE), İngilizce anlamlar (yalnızca yazım için),
 *        sıklık puanı ve sırası, çekimli biçimler (sözlük için).
 * Dilbilgisi alanları ELLE yazılmaz; words.json bu dosyadan derlenir (scripts/de-assemble.ts).
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  compareFacts,
  deEntriesFor,
  type DeFacts,
  deFacts,
  DE_FILE,
  type EnFacts,
  enFacts,
  EN_FILE,
  FREQ_FILE,
  formOfTargets,
  isFormOfEntry,
  mergeEn,
  primaryEnGroup,
  readJsonl,
} from "./de-raw";

const ROOT = process.cwd();
const OUT = path.join(ROOT, "data", "de", "candidates.json");
const TOPICS = path.join(ROOT, "data", "de", "topic-words.json");

/** Bankaya girebilecek POS'lar. Özel isim, kısaltma, ek, deyim girmez; ünlem yalnızca konu listesinden. */
export const BANK_POS = ["noun", "verb", "adj", "adv", "pron", "prep", "conj", "num", "det", "article", "particle", "intj"] as const;
const FREQ_POS = new Set<string>(BANK_POS.filter((p) => p !== "intj"));

function arg(name: string, fallback: number): number {
  const i = process.argv.indexOf(name);
  return i > -1 ? Number(process.argv[i + 1]) : fallback;
}

function loadFreq(): Map<string, number> {
  const freq = new Map<string, number>();
  for (const line of readFileSync(FREQ_FILE, "utf8").split(/\r?\n/)) {
    const [w, c] = line.trim().split(/\s+/);
    if (w && c) freq.set(w.toLowerCase(), (freq.get(w.toLowerCase()) ?? 0) + Number(c));
  }
  return freq;
}

function loadTopics(): Map<string, string> {
  const raw = JSON.parse(readFileSync(TOPICS, "utf8")) as { topics: Record<string, string[]> };
  const out = new Map<string, string>();
  for (const [topic, words] of Object.entries(raw.topics)) for (const w of words) if (!out.has(w)) out.set(w, topic);
  return out;
}

async function main() {
  const top = arg("--top", 2000);
  const freq = loadFreq();
  const topics = loadTopics();
  console.log(`Sıklık listesi: ${freq.size} biçim; konu listesi: ${topics.size} lemma`);

  // Geçiş A: biçim → lemma anahtarları (yalnızca sıklık listesindeki biçimler)
  const formLemmas = new Map<string, Set<string>>();
  const add = (form: string, key: string) => {
    const lf = form.toLowerCase();
    if (!freq.has(lf)) return;
    let set = formLemmas.get(lf);
    if (!set) formLemmas.set(lf, (set = new Set()));
    set.add(key);
  };
  let n = 0;
  for await (const e of readJsonl(EN_FILE)) {
    if (++n % 200000 === 0) console.log(`  A: ${n} girdi`);
    if (e.lang_code !== "de" || !e.word || !e.pos) continue;
    if (isFormOfEntry(e)) {
      for (const t of formOfTargets(e)) add(e.word, `${t}|${e.pos}`);
      continue;
    }
    if (!FREQ_POS.has(e.pos) && !(e.pos === "intj" && topics.has(e.word))) continue;
    for (const f of enFacts(e).forms) add(f, `${e.word}|${e.pos}`);
  }

  const score = new Map<string, number>();
  for (const [lf, keys] of formLemmas) for (const k of keys) score.set(k, (score.get(k) ?? 0) + (freq.get(lf) ?? 0));
  const ranked = [...score.entries()].sort((a, b) => b[1] - a[1]);
  const chosenWords = new Set<string>();
  for (const [k] of ranked) {
    if (chosenWords.size >= top) break;
    const w = k.split("|")[0];
    // Çok kelimeli ve tek harfli lemmalar (kısaltma, harf adı) bankaya girmez.
    if (/\s/.test(w) || [...w].length < 2) continue;
    chosenWords.add(w);
  }
  for (const w of topics.keys()) chosenWords.add(w);
  console.log(`Seçilen lemma: ${chosenWords.size} (ilk ${top} sıklık + konu listesi)`);

  // Geçiş B: seçilen lemmaların İngilizce Wiktionary bilgileri
  const en = new Map<string, EnFacts[]>();
  for await (const e of readJsonl(EN_FILE)) {
    if (e.lang_code !== "de" || !e.word || !e.pos || !chosenWords.has(e.word) || isFormOfEntry(e)) continue;
    if (!(BANK_POS as readonly string[]).includes(e.pos)) continue;
    const k = `${e.word}|${e.pos}`;
    en.set(k, [...(en.get(k) ?? []), enFacts(e)]);
  }

  // Geçiş C: Almanca Wiktionary (çapraz kontrol + Türkçe)
  const de = new Map<string, DeFacts[]>();
  const deByWord = new Map<string, DeFacts[]>();
  n = 0;
  for await (const e of readJsonl(DE_FILE)) {
    if (++n % 200000 === 0) console.log(`  C: ${n} girdi`);
    if (e.lang_code !== "de" || !e.word || !e.pos || !chosenWords.has(e.word)) continue;
    const k = `${e.word}|${e.pos}`;
    const facts = deFacts(e);
    de.set(k, [...(de.get(k) ?? []), facts]);
    deByWord.set(e.word, [...(deByWord.get(e.word) ?? []), facts]);
  }

  const wordScore = new Map<string, number>();
  for (const [k, s] of score) {
    const w = k.split("|")[0];
    wordScore.set(w, Math.max(wordScore.get(w) ?? 0, s));
  }

  const candidates = [...chosenWords]
    .map((word) => {
      const options = (BANK_POS as readonly string[])
        .filter((pos) => en.has(`${word}|${pos}`))
        .map((pos) => {
          const k = `${word}|${pos}`;
          const enList = en.get(k) ?? [];
          const deList = deEntriesFor(word, pos, de, deByWord);
          const cmp = compareFacts(pos, enList, deList);
          const merged = enList.length ? mergeEn(primaryEnGroup(pos, enList)) : null;
          return {
            pos,
            ok: cmp.ok && !(merged?.excluded ?? false),
            problems: merged?.excluded ? [...cmp.problems, "bütün anlamları eski/kaba/nadir etiketli"] : cmp.problems,
            grammar: cmp.grammar,
            score: score.get(k) ?? 0,
            en_glosses: merged?.glosses ?? [],
            tr_candidates: [...new Map(deList.flatMap((d) => d.tr).map((t) => [`${t.word}|${t.sense}`, t])).values()].slice(0, 12),
            forms: [...new Set([...(merged?.forms ?? []), ...deList.flatMap((d) => d.forms)])],
          };
        });
      return { lemma: word, score: wordScore.get(word) ?? 0, topic: topics.get(word) ?? null, options };
    })
    .filter((c) => c.options.length > 0)
    .sort((a, b) => b.score - a.score || a.lemma.localeCompare(b.lemma, "de"));

  const out = {
    note: "scripts/de-build.ts çıktısı (elle düzenlenmez). Dilbilgisi alanları KAIKKI-EN-DE ile KAIKKI-DE uyuşunca dolar; ok=false = DOĞRULANMADI.",
    source_ids: ["KAIKKI-EN-DE", "KAIKKI-DE", "FREQ-OS2018", "CLAUDE-TOPIC"],
    built_at: new Date().toISOString().slice(0, 10),
    candidates: candidates.map((c, i) => ({ rank: i + 1, ...c })),
  };
  writeFileSync(OUT, `${JSON.stringify(out, null, 1)}\n`);
  const okCount = candidates.filter((c) => c.options.some((o) => o.ok)).length;
  console.log(`Aday: ${candidates.length}; en az bir POS'u doğrulanan: ${okCount}. Çıktı: data/de/candidates.json`);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.stack : e);
  process.exit(1);
});
