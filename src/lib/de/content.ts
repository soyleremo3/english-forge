import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";

// Almanca kelime bankası şeması ve içerik kuralları (docs/DE_SPEC.md 1, 3, 13).
// Dilbilgisi alanları (genders, plural, present, preterite, participle, aux, forms) ELLE yazılmaz:
// scripts/de-assemble.ts onları data/de/candidates.json dosyasından (Wiktionary) kopyalar, de:verify ham veriyle karşılaştırır.

export const DE_GENDERS = ["m", "f", "n"] as const;
export type DeGender = (typeof DE_GENDERS)[number];
export const DE_ARTICLE: Record<DeGender, "der" | "die" | "das"> = { m: "der", f: "die", n: "das" };
export const DE_PERSONS = ["ich", "du", "er", "wir", "ihr", "sie"] as const;
export type DePerson = (typeof DE_PERSONS)[number];
export const DE_AUX = ["haben", "sein"] as const;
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

/** Geçerli kaynak kimlikleri (docs/DE_SOURCES.md). */
export const DE_SOURCE_IDS = [
  "KAIKKI-EN-DE",
  "KAIKKI-DE",
  "FREQ-OS2018",
  "CLAUDE-TR",
  "CLAUDE-EX",
  "CLAUDE-TOPIC",
  "CLAUDE-LESSON",
] as const;

const nonEmpty = z.string().trim().min(1);
const forms = z.array(nonEmpty).min(1);

export const deMeaningSchema = z.object({
  text: nonEmpty.max(60),
  /** wiktionary = KAIKKI-DE Türkçe çevirisi; claude = kaynakta yoktu, Claude çevirisi (CLAUDE-TR) */
  origin: z.enum(["wiktionary", "claude"]),
});
export type DeMeaning = z.infer<typeof deMeaningSchema>;

export const deWordSchema = z.object({
  lemma: nonEmpty,
  pos: z.enum(DE_POS),
  genders: z.array(z.enum(DE_GENDERS)).min(1).optional(),
  plural: forms.optional(),
  plural_none: z.literal(true).optional(),
  /** Yalnız çoğul isim (die Eltern): artikel "die", tekil yok */
  plural_only: z.literal(true).optional(),
  present: z.record(z.enum(DE_PERSONS), forms).optional(),
  preterite: forms.optional(),
  participle: forms.optional(),
  aux: z.array(z.enum(DE_AUX)).min(1).optional(),
  tr_meanings: z.array(deMeaningSchema).min(1).max(3),
  example_de: nonEmpty,
  example_tr: nonEmpty,
  cefr: z.enum(["A1", "A2"]),
  /** Seviye sıklık sırasından tahmin edildi (DE_SPEC 3) */
  cefr_estimated: z.literal(true),
  rank: z.number().int().positive(),
  topic: z.string().nullable(),
  forms: z.array(nonEmpty),
  source_ids: z.array(z.enum(DE_SOURCE_IDS)).min(1),
});
export type DeWord = z.infer<typeof deWordSchema>;

export const deWordsFileSchema = z.object({
  source: z.literal("de_core"),
  license: z.string(),
  words: z.array(deWordSchema),
});

/** Bir alanın kurallara uymadığı her durum için okunur bir sorun metni (boş dizi = geçerli). */
export function wordProblems(w: DeWord): string[] {
  const p: string[] = [];
  if (w.pos === "noun" && w.plural_only) {
    if (w.genders || w.plural || w.plural_none) p.push("yalnız çoğul isimde cins/çoğul alanı");
  } else if (w.pos === "noun") {
    if (!w.genders) p.push("isimde artikel yok");
    if (!w.plural && !w.plural_none) p.push("isimde çoğul ya da 'çoğulu yok' yok");
    if (w.plural && w.plural_none) p.push("hem çoğul hem 'çoğulu yok'");
  }
  if (w.pos === "noun" && w.lemma[0] !== w.lemma[0].toUpperCase()) p.push("isim büyük harfle başlamıyor");
  if (w.pos !== "noun" && (w.genders || w.plural || w.plural_none || w.plural_only)) p.push("isim olmayan kelimede artikel/çoğul");
  if (w.pos === "verb") {
    if (!w.present || DE_PERSONS.some((k) => !w.present?.[k])) p.push("fiilde Präsens eksik");
    if (!w.preterite) p.push("fiilde Präteritum yok");
    if (!w.participle) p.push("fiilde Partizip II yok");
    if (!w.aux) p.push("fiilde yardımcı fiil yok");
  } else if (w.present || w.preterite || w.participle || w.aux) p.push("fiil olmayan kelimede çekim");
  if (!exampleHasForm(w)) p.push("örnek cümlede kelimenin bir biçimi yok");
  if (w.tr_meanings.some((m) => m.origin === "claude") && !w.source_ids.includes("CLAUDE-TR")) p.push("Claude çevirisi var ama CLAUDE-TR yok");
  if (!w.source_ids.includes("KAIKKI-EN-DE") || !w.source_ids.includes("KAIKKI-DE")) p.push("Wiktionary kaynakları eksik");
  if (!w.source_ids.includes("CLAUDE-EX")) p.push("örnek cümle kaynağı (CLAUDE-EX) yok");
  return p;
}

/** Bütün geçerli biçimler: lemma, Wiktionary biçimleri ve dilbilgisi alanlarındaki biçimler. */
export function allForms(w: DeWord): string[] {
  const out = new Set<string>([w.lemma, ...w.forms, ...(w.plural ?? []), ...(w.preterite ?? []), ...(w.participle ?? [])]);
  for (const k of DE_PERSONS) for (const f of w.present?.[k] ?? []) out.add(f);
  return [...out];
}

const tokenize = (s: string) => s.toLowerCase().split(/[^\p{L}]+/u).filter(Boolean);

/**
 * Örnek cümlede kelimenin bir biçimi geçmeli. Ayrılabilen fiillerde (aufstehen → "stehe … auf") önek ayrı yazıldığı için
 * kök biçim + önek birlikte de kabul edilir.
 */
export function exampleHasForm(w: DeWord): boolean {
  const tokens = new Set(tokenize(w.example_de));
  const all = allForms(w).map((f) => f.toLowerCase());
  if (all.some((f) => !f.includes(" ") && tokens.has(f))) return true;
  // çok kelimeli biçimler ("stehe auf") ve ayrılabilen fiiller
  return all.some((f) => f.includes(" ") && f.split(" ").every((part) => tokens.has(part)));
}

// --- Doğrulama kaydı özeti (verification.json) ---

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value as Record<string, unknown>)
        .sort()
        .map((k) => [k, canonical((value as Record<string, unknown>)[k])]),
    );
  }
  return value;
}

/** Doğrulanan alanların özeti: dilbilgisi + örnek cümle + biçimler. Türkçe anlam değişince yeniden doğrulama gerekmez. */
export function deWordHash(w: DeWord): string {
  const verified = {
    lemma: w.lemma,
    pos: w.pos,
    genders: w.genders,
    plural: w.plural,
    plural_none: w.plural_none,
    plural_only: w.plural_only,
    present: w.present,
    preterite: w.preterite,
    participle: w.participle,
    aux: w.aux,
    forms: w.forms,
    example_de: w.example_de,
  };
  return createHash("sha256").update(JSON.stringify(canonical(verified))).digest("hex").slice(0, 32);
}

export const DE_WORDS_PATH = path.join(process.cwd(), "data", "de", "words.json");
export const DE_VERIFICATION_PATH = path.join(process.cwd(), "data", "de", "verification.json");

export function loadDeWords(file = DE_WORDS_PATH): DeWord[] {
  return deWordsFileSchema.parse(JSON.parse(readFileSync(file, "utf8"))).words;
}
