/**
 * Almanca içerik doğrulayıcı (DE_SPEC 13): npm run de:verify
 *
 * data/de/words.json'daki her kelimenin dilbilgisi alanlarını ham Wiktionary verisiyle yeniden karşılaştırır:
 *   - KAIKKI-EN-DE ile KAIKKI-DE aynı lemma + POS için uyuşmalı (scripts/de-raw.ts compareFacts, de-build ile AYNI kural);
 *   - words.json'daki genders / plural / present / preterite / participle / aux tam olarak uyuşan değerlere eşit olmalı;
 *   - forms listesi ham kaynaktaki biçimlerin alt kümesi olmalı;
 *   - örnek cümlede kelimenin bir biçimi geçmeli; şema kuralları (wordProblems) geçmeli.
 * Dilbilgisi dersleri (data/de/grammar.json, DE_SPEC 15): banka dayanakları (çekim, Partizip II, cins, çoğul, yardımcı fiil),
 * ham tablo dayanakları (KAIKKI-EN-DE etiketli biçimler: der/ein/kein/mein…, Präteritum, Komparativ, zamirler) ve edat hâlleri
 * (KAIKKI-DE "with-dative"/"with-accusative"); ayrıca bütün Almanca metinlerdeki her kelime banka ya da ham kaynakta bir biçim olmalı.
 * Ham dosyaların sha256'sı data/de/sources.lock.json ile aynı olmalı.
 * Çıktı: data/de/verification.json → {sources: {id: sha256}, items: {lemma: {hash, result, problems?}}, lessons: {id: {hash, result, problems?}}}
 * npm test bu dosyayı okur; ham veri gerekmez.
 */
import { createHash } from "node:crypto";
import { createReadStream, existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { allForms, DE_PERSONS, type DeWord, deWordHash, DE_VERIFICATION_PATH, loadDeWords, wordProblems } from "@/lib/de/content";
import { DE_LESSONS, lessonBasisProblems } from "@/lib/de/grammar";
import { lessonHash, lessonNeededTokens, type RawForm, type RawSenseInfo, rawBasisProblems, tokenKnown } from "@/lib/de/grammar-verify";
import { compareFacts, deEntriesFor, POS_MAP, type DeFacts, deFacts, DE_FILE, type EnFacts, enFacts, EN_FILE, entryForms, isFormOfEntry, readJsonl } from "./de-raw";

const ROOT = process.cwd();
const LOCK = path.join(ROOT, "data", "de", "sources.lock.json");

async function sha256(file: string): Promise<string> {
  const hash = createHash("sha256");
  await pipeline(createReadStream(file), hash);
  return hash.digest("hex");
}

const sameList = (a: string[] | undefined, b: string[] | undefined) =>
  JSON.stringify([...(a ?? [])].sort()) === JSON.stringify([...(b ?? [])].sort());

export function grammarMismatches(w: DeWord, expected: ReturnType<typeof compareFacts>["grammar"]): string[] {
  const p: string[] = [];
  if (w.pos === "noun") {
    if (!sameList(w.genders, expected.genders)) p.push(`artikel: banka=${w.genders?.join("/")} kaynak=${expected.genders?.join("/") ?? "-"}`);
    if (!sameList(w.plural, expected.plural)) p.push(`çoğul: banka=${w.plural?.join(", ") ?? "-"} kaynak=${expected.plural?.join(", ") ?? "-"}`);
    if (!!w.plural_none !== !!expected.plural_none) p.push("çoğulu yok bilgisi kaynakla uyuşmuyor");
    if (!!w.plural_only !== !!expected.plural_only) p.push("yalnız çoğul bilgisi kaynakla uyuşmuyor");
  }
  if (w.pos === "verb") {
    for (const k of DE_PERSONS) {
      if (!sameList(w.present?.[k], expected.present?.[k])) p.push(`Präsens ${k}: banka=${w.present?.[k]?.join(", ")} kaynak=${expected.present?.[k]?.join(", ") ?? "-"}`);
    }
    if (!sameList(w.preterite, expected.preterite)) p.push(`Präteritum: banka=${w.preterite?.join(", ")} kaynak=${expected.preterite?.join(", ") ?? "-"}`);
    if (!sameList(w.participle, expected.participle)) p.push(`Partizip II: banka=${w.participle?.join(", ")} kaynak=${expected.participle?.join(", ") ?? "-"}`);
    if (!sameList(w.aux, expected.aux)) p.push(`yardımcı fiil: banka=${w.aux?.join("/")} kaynak=${expected.aux?.join("/") ?? "-"}`);
  }
  return p;
}

async function main() {
  for (const f of [EN_FILE, DE_FILE]) {
    if (!existsSync(f)) throw new Error(`${path.basename(f)} yok: önce npx tsx scripts/de-fetch.ts`);
  }
  const lock = JSON.parse(readFileSync(LOCK, "utf8")) as { sources: { source_id: string; file: string; sha256: string }[] };
  const sources: Record<string, string> = {};
  for (const s of lock.sources) {
    const file = path.join(ROOT, ".cache", "de", s.file);
    const digest = await sha256(file);
    if (digest !== s.sha256) throw new Error(`${s.source_id}: dosya kilitteki sürümden farklı. de-fetch ile yeniden indirin ya da kilidi güncelleyin.`);
    sources[s.source_id] = digest;
  }

  const words = loadDeWords();
  const wanted = new Map(words.map((w) => [w.lemma, w]));
  const rawPos = (w: DeWord) => Object.keys(POS_MAP).filter((k) => POS_MAP[k] === w.pos);

  // Dersler için: gereken kelimeler, ham tablo biçimleri ve edat etiketleri.
  const neededTokens = new Set(DE_LESSONS.flatMap(lessonNeededTokens).flatMap((t) => [t, t.charAt(0).toLowerCase() + t.slice(1)]));
  const knownTokens = new Set<string>(words.flatMap((w) => allForms(w)).flatMap((f) => f.split(" ")).filter((t) => neededTokens.has(t)));
  const lessonBases = DE_LESSONS.flatMap((l) => [...(l.table?.rows.flat() ?? []), ...l.exercises]).flatMap((x) => (typeof x === "string" ? [] : (x.b ?? [])));
  const rawKeys = new Set(lessonBases.flatMap((b) => ("p" in b ? [`${b.p}|${b.pos}`] : [])));
  const rawPreps = new Set(lessonBases.flatMap((b) => ("prep" in b ? [b.prep] : [])));
  const senseKeys = new Set(lessonBases.flatMap((b) => ("f" in b ? [`${b.f}|${b.pos}`] : [])));
  const rawSenses = new Map<string, RawSenseInfo[]>();
  const rawForms = new Map<string, RawForm[]>();
  const prepTags = new Map<string, Set<string>>();

  const en = new Map<string, EnFacts[]>();
  for await (const e of readJsonl(EN_FILE)) {
    if (e.lang_code === "de" && e.word) {
      for (const f of [e.word, ...entryForms(e)]) if (neededTokens.has(f)) knownTokens.add(f);
      const key = `${e.word}|${e.pos}`;
      if (senseKeys.has(key)) {
        const list = (e.senses ?? []).map((sense) => ({ tags: sense.tags ?? [], of: (sense.form_of ?? []).map((x) => x.word ?? "") }));
        rawSenses.set(key, [...(rawSenses.get(key) ?? []), ...list]);
      }
      if (rawKeys.has(key)) {
        const list = (e.forms ?? []).filter((f) => f.form && !(f.tags ?? []).includes("table-tags")).map((f) => ({ form: f.form ?? "", tags: f.tags ?? [] }));
        rawForms.set(key, [...(rawForms.get(key) ?? []), ...list]);
      }
    }
    if (e.lang_code !== "de" || !e.word || !e.pos || isFormOfEntry(e)) continue;
    const w = wanted.get(e.word);
    if (!w || !rawPos(w).includes(e.pos)) continue;
    en.set(`${e.word}|${e.pos}`, [...(en.get(`${e.word}|${e.pos}`) ?? []), enFacts(e)]);
  }
  const de = new Map<string, DeFacts[]>();
  const deByWord = new Map<string, DeFacts[]>();
  for await (const e of readJsonl(DE_FILE)) {
    if (e.lang_code === "de" && e.word && e.pos === "prep" && rawPreps.has(e.word)) {
      const set = prepTags.get(e.word) ?? new Set<string>();
      for (const sense of e.senses ?? []) for (const t of sense.tags ?? []) set.add(t);
      prepTags.set(e.word, set);
    }
    if (e.lang_code !== "de" || !e.word || !e.pos || !wanted.has(e.word)) continue;
    const facts = deFacts(e);
    de.set(`${e.word}|${e.pos}`, [...(de.get(`${e.word}|${e.pos}`) ?? []), facts]);
    deByWord.set(e.word, [...(deByWord.get(e.word) ?? []), facts]);
  }

  const items: Record<string, { hash: string; result: "pass" | "fail"; problems?: string[] }> = {};
  for (const w of words) {
    // Aynı banka POS'una birden çok Wiktionary POS düşebilir (det/article): kaynakta bulunan ilkini kullan.
    const pos = rawPos(w).find((p) => en.has(`${w.lemma}|${p}`) && deEntriesFor(w.lemma, p, de, deByWord).length) ?? rawPos(w)[0];
    const enList = en.get(`${w.lemma}|${pos}`) ?? [];
    const deList = deEntriesFor(w.lemma, pos, de, deByWord);
    const cmp = compareFacts(pos, enList, deList);
    const rawForms = new Set([...enList.flatMap((e) => e.forms), ...deList.flatMap((d) => d.forms)]);
    const problems = [
      ...cmp.problems,
      ...grammarMismatches(w, cmp.grammar),
      ...w.forms.filter((f) => !rawForms.has(f)).map((f) => `biçim kaynakta yok: ${f}`),
      ...wordProblems(w),
    ];
    items[w.lemma] = { hash: deWordHash(w), result: problems.length ? "fail" : "pass", ...(problems.length ? { problems } : {}) };
  }

  const bank = new Map(words.map((w) => [w.lemma, w]));
  const lessons: Record<string, { hash: string; result: "pass" | "fail"; problems?: string[] }> = {};
  for (const lesson of DE_LESSONS) {
    const problems = [
      ...lessonBasisProblems(lesson, bank),
      ...rawBasisProblems(lesson, { forms: rawForms, prepTags, senses: rawSenses }),
      ...lessonNeededTokens(lesson)
        .filter((t) => !tokenKnown(t, knownTokens))
        .map((t) => `kelime kaynakta yok: ${t}`),
    ];
    lessons[lesson.id] = { hash: lessonHash(lesson), result: problems.length ? "fail" : "pass", ...(problems.length ? { problems } : {}) };
  }

  writeFileSync(DE_VERIFICATION_PATH, `${JSON.stringify({ note: "npm run de:verify çıktısı (elle düzenlenmez).", sources, items, lessons }, null, 1)}\n`);
  const failedWords = Object.entries(items).filter(([, v]) => v.result === "fail");
  const failedLessons = Object.entries(lessons).filter(([, v]) => v.result === "fail");
  console.log(
    `Doğrulandı: ${words.length - failedWords.length}/${words.length} kelime, ${DE_LESSONS.length - failedLessons.length}/${DE_LESSONS.length} ders.`,
  );
  const failed = [...failedWords, ...failedLessons.map(([id, v]) => [`ders ${id}`, v] as const)];
  if (failed.length) {
    for (const [lemma, v] of failed.slice(0, 80)) console.error(`  ${lemma}: ${v.problems?.join("; ")}`);
    process.exit(1);
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
