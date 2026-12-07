/**
 * Almanca ham Wiktionary verisinden dilbilgisi alanlarını çıkaran ORTAK kod (de-build ve de-verify kullanır).
 * Ham dosyalar .cache/de/ altında (scripts/de-fetch.ts). Satır satır akışla okunur; bellek dostu.
 *
 * Kaynaklar (docs/DE_SOURCES.md):
 *   KAIKKI-EN-DE  İngilizce Wiktionary'nin Almanca girdileri (asıl kaynak: cins, çoğul, Präsens, Präteritum, Partizip II, yardımcı fiil)
 *   KAIKKI-DE     Almanca Wiktionary (çapraz kontrol + Türkçe çeviriler)
 */
import { createReadStream } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { createGunzip } from "node:zlib";

export const CACHE_DIR = path.join(process.cwd(), ".cache", "de");
export const EN_FILE = path.join(CACHE_DIR, "kaikki-en-german.jsonl.gz");
export const DE_FILE = path.join(CACHE_DIR, "kaikki-de-deutsch.jsonl.gz");
export const FREQ_FILE = path.join(CACHE_DIR, "de_50k.txt");

import type { DePos } from "@/lib/de/content";

/** Wiktionary POS → banka POS (iki çıkarım da aynı İngilizce adları kullanır) */
export const POS_MAP: Record<string, DePos> = {
  noun: "noun",
  verb: "verb",
  adj: "adjective",
  adv: "adverb",
  pron: "pronoun",
  prep: "preposition",
  conj: "conjunction",
  det: "determiner",
  article: "determiner",
  num: "numeral",
  particle: "particle",
  intj: "interjection",
};

export type Gender = "m" | "f" | "n";
export type Aux = "haben" | "sein";
export const PERSONS = ["ich", "du", "er", "wir", "ihr", "sie"] as const;
export type Person = (typeof PERSONS)[number];

type RawForm = { form?: string; tags?: string[]; source?: string; pronouns?: string[] };
type RawSense = { glosses?: string[]; tags?: string[]; form_of?: { word?: string }[] };
type RawTranslation = { lang_code?: string; code?: string; lang?: string; word?: string; sense?: string; sense_index?: string };
export type RawEntry = {
  word?: string;
  pos?: string;
  lang_code?: string;
  lang?: string;
  tags?: string[];
  senses?: RawSense[];
  forms?: RawForm[];
  head_templates?: { name?: string; args?: Record<string, string>; expansion?: string }[];
  translations?: RawTranslation[];
};

export async function* readJsonl(file: string): AsyncGenerator<RawEntry> {
  const input = createReadStream(file).pipe(createGunzip());
  const rl = createInterface({ input, crlfDelay: Infinity });
  for await (const line of rl) {
    if (!line) continue;
    try {
      yield JSON.parse(line) as RawEntry;
    } catch {
      // bozuk satır: atlanır
    }
  }
}

const GENDER_TAG: Record<string, Gender> = { masculine: "m", feminine: "f", neuter: "n" };
/** Bu etiketlerden biri bütün anlamlarda varsa kelime bankaya alınmaz. */
export const EXCLUDE_SENSE_TAGS = ["vulgar", "offensive", "derogatory", "slur", "pejorative", "ethnic"];

const PLURAL_QUALIFIERS = ["rare", "uncommon", "error-unknown-tag", "colloquial", "informal"];

const has = (tags: string[] | undefined, ...want: string[]) => want.every((w) => (tags ?? []).includes(w));
const hasAny = (tags: string[] | undefined, ...want: string[]) => want.some((w) => (tags ?? []).includes(w));

/** Lemma başlık şablonları (de-noun, de-verb …). Çekimli biçim girdileri genel "head" şablonunu kullanır. */
const LEMMA_HEAD = /^de-(noun|verb|adj|adv|pron|prep|conj|det|num|particle|intj|art)/;

/**
 * Çekimli biçim girdisi mi (Häuser, ging, gegangen)? Türetilmiş lemmalar da "form-of" taşır
 * (Freundin "female equivalent of Freund", Lehrer "agent noun of lehren") ama kendi lemma şablonları vardır; onlar lemmadır.
 */
export function isFormOfEntry(e: RawEntry): boolean {
  const senses = e.senses ?? [];
  if (senses.length === 0 || !senses.every((s) => (s.form_of?.length ?? 0) > 0 || hasAny(s.tags, "form-of", "alt-of"))) return false;
  return !(e.head_templates ?? []).some((h) => LEMMA_HEAD.test(h.name ?? ""));
}

export function formOfTargets(e: RawEntry): string[] {
  return [...new Set((e.senses ?? []).flatMap((s) => (s.form_of ?? []).map((f) => f.word ?? "")).filter(Boolean))];
}

/** Dönüşlü fiil tablolarında kişi zamirinden sonra gelen dönüşlü zamir: "freue mich" → "freue". Ayrılabilen önek kalır. */
export function stripReflexive(form: string): string {
  return form.replace(/\s+(mich|dich|sich|uns|euch)(?=\s|$)/u, "").trim();
}

/** Edilgen, dilek ve emir kipleri: Präsens/Präteritum karşılaştırmasına girmez. */
const NON_ACTIVE = ["processual-passive", "statal-passive", "passive", "subjunctive", "subjunctive-i", "subjunctive-ii", "imperative", "perfect", "pluperfect", "future", "future-i", "future-ii"];

const singleWord = (s: string) => /^[\p{L}-]+$/u.test(s);

/** Lemma girdisinin tek kelimelik bütün biçimleri (sözlükte çekimli biçimden lemmaya). */
export function entryForms(e: RawEntry): string[] {
  const out = new Set<string>();
  if (e.word && singleWord(e.word)) out.add(e.word);
  for (const f of e.forms ?? []) {
    const form = f.form ?? "";
    if (!form || hasAny(f.tags, "table-tags", "inflection-template", "auxiliary", "romanization")) continue;
    if (singleWord(form)) out.add(form);
  }
  return [...out];
}

export type EnFacts = {
  word: string;
  pos: string;
  genders: Gender[];
  plurals: string[];
  noPlural: boolean;
  /** Yalnız çoğul isim (die Eltern) */
  pluralOnly: boolean;
  present: Partial<Record<Person, string[]>>;
  preterite: string[];
  participle: string[];
  aux: Aux[];
  glosses: string[];
  excluded: boolean;
  forms: string[];
};

function uniq<T>(xs: T[]): T[] {
  return [...new Set(xs)];
}

/** İngilizce Wiktionary girdisinden (KAIKKI-EN-DE) dilbilgisi alanları. */
export function enFacts(e: RawEntry): EnFacts {
  // Türetilmiş lemmalarda (Freundin, Lehrer) bütün anlamlar "form-of" taşır; cins yine anlam etiketindedir.
  const own = (e.senses ?? []).filter((s) => !(s.form_of?.length ?? 0));
  const senses = own.length ? own : (e.senses ?? []);
  const genders = uniq(senses.flatMap((s) => (s.tags ?? []).map((t) => GENDER_TAG[t]).filter((g): g is Gender => !!g)));
  const head = (e.forms ?? []).filter((f) => !f.source);
  const conj = (e.forms ?? []).filter((f) => f.source === "conjugation");
  // Başlıktaki çoğul: "plural" etiketi + yalnızca niteleyiciler ("(rare) Sporte", "(sorts of tea) Tees").
  const plurals = uniq(
    head
      .filter((f) => (f.tags ?? []).includes("plural") && (f.tags ?? []).every((t) => t === "plural" || PLURAL_QUALIFIERS.includes(t)))
      .map((f) => f.form ?? "")
      .filter(Boolean),
  );
  const pluralOnly = senses.length > 0 && senses.every((s) => (s.tags ?? []).includes("plural-only"));
  const expansion = e.head_templates?.map((h) => h.expansion ?? "").join(" ") ?? "";
  const noPlural = plurals.length === 0 && /no plural|uncountable/.test(expansion);

  const present: Partial<Record<Person, string[]>> = {};
  const personTags: Record<Person, string[]> = {
    ich: ["first-person", "singular"],
    du: ["second-person", "singular"],
    er: ["third-person", "singular"],
    wir: ["first-person", "plural"],
    ihr: ["second-person", "plural"],
    sie: ["third-person", "plural"],
  };
  for (const p of PERSONS) {
    const forms = conj
      .filter((f) => has(f.tags, "indicative", "present", ...personTags[p]) && !hasAny(f.tags, "multiword-construct", "subjunctive"))
      .map((f) => f.form ?? "")
      .filter(Boolean);
    if (forms.length) present[p] = uniq(forms);
  }
  // 3. tekil şimdiki zaman başlık satırında da var; tablo yoksa oradan.
  if (!present.er) {
    const er = head.filter((f) => has(f.tags, "present", "singular", "third-person")).map((f) => f.form ?? "");
    if (er.length) present.er = uniq(er);
  }
  const preterite = uniq(
    conj
      .filter((f) => has(f.tags, "indicative", "preterite", "singular", "third-person") && !hasAny(f.tags, "multiword-construct"))
      .map((f) => f.form ?? "")
      .concat(head.filter((f) => f.tags?.length === 1 && f.tags[0] === "past").map((f) => f.form ?? ""))
      .filter(Boolean),
  );
  const participle = uniq(
    (e.forms ?? []).filter((f) => has(f.tags, "participle", "past") && !hasAny(f.tags, "multiword-construct")).map((f) => f.form ?? "").filter(Boolean),
  );
  const aux = uniq(
    (e.forms ?? [])
      .filter((f) => has(f.tags, "auxiliary"))
      .map((f) => f.form ?? "")
      .filter((a): a is Aux => a === "haben" || a === "sein"),
  );
  const allTags = senses.map((s) => s.tags ?? []);
  const excluded = senses.length > 0 && allTags.every((t) => t.some((x) => EXCLUDE_SENSE_TAGS.includes(x)));
  return {
    word: e.word ?? "",
    pos: e.pos ?? "",
    genders,
    plurals,
    noPlural,
    pluralOnly,
    present,
    preterite,
    participle,
    aux,
    glosses: senses.flatMap((s) => s.glosses ?? []).slice(0, 4),
    excluded,
    forms: entryForms(e),
  };
}

export type DeFacts = {
  word: string;
  pos: string;
  genders: Gender[];
  plurals: string[];
  pluralOnly: boolean;
  present: Partial<Record<Person, string[]>>;
  preterite: string[];
  participle: string[];
  aux: Aux[];
  tr: { word: string; sense: string }[];
  forms: string[];
};

/** Almanca Wiktionary girdisinden (KAIKKI-DE) çapraz kontrol alanları ve Türkçe çeviriler. */
export function deFacts(e: RawEntry): DeFacts {
  const forms = e.forms ?? [];
  const genders = uniq([...(e.tags ?? []), ...(e.senses ?? []).flatMap((s) => s.tags ?? [])].map((t) => GENDER_TAG[t]).filter((g): g is Gender => !!g));
  const plurals = uniq(forms.filter((f) => has(f.tags, "nominative", "plural")).map((f) => f.form ?? "").filter((f) => f && f !== "—" && f !== "-"));
  const personTags: Record<Person, string[]> = {
    ich: ["first-person", "singular"],
    du: ["second-person", "singular"],
    er: ["third-person", "singular"],
    wir: ["first-person", "plural"],
    ihr: ["second-person", "plural"],
    sie: ["third-person", "plural"],
  };
  const present: Partial<Record<Person, string[]>> = {};
  for (const p of PERSONS) {
    const v = forms
      .filter((f) => has(f.tags, "present", "indicative", ...personTags[p]) && !hasAny(f.tags, ...NON_ACTIVE))
      .map((f) => stripReflexive((f.form ?? "").replace(/^(ich|du|er|sie|es|er\/sie\/es|wir|ihr|sie\/Sie)\s+/u, "")))
      .filter(Boolean);
    if (v.length) present[p] = uniq(v);
  }
  // Başlıktaki ("Deutsch Verb Übersicht") Präsens satırları kişi zamiriyle işaretli: {form: "freue", pronouns: ["ich"]}.
  // Tabloda kişi etiketi olmayan dönüşlü fiillerde tek kaynak budur.
  const headPerson: Record<string, Person> = { ich: "ich", du: "du", er: "er" };
  for (const f of forms) {
    if (f.source || !(f.tags?.length === 1 && f.tags[0] === "present") || !f.form) continue;
    const person = (f.pronouns ?? []).map((pr) => headPerson[pr]).find(Boolean);
    if (person && !present[person]) present[person] = [f.form];
  }
  // Präteritum: başlıktaki "past" (yalnız etiket) ya da tablodaki 3. tekil, etken, haber kipi.
  const preterite = uniq(
    forms
      .filter(
        (f) =>
          (f.tags?.length === 1 && f.tags[0] === "past") ||
          (has(f.tags, "past", "indicative", "third-person", "singular") && !hasAny(f.tags, ...NON_ACTIVE)),
      )
      .map((f) => (f.form ?? "").replace(/^(er|sie|es|er\/sie\/es)\s+/u, ""))
      .filter(Boolean),
  );
  const participle = uniq(forms.filter((f) => has(f.tags, "participle", "past") || has(f.tags, "participle-2")).map((f) => f.form ?? "").filter(Boolean));
  const aux = uniq(
    forms
      .filter((f) => has(f.tags, "auxiliary"))
      .map((f) => f.form ?? "")
      .filter((a): a is Aux => a === "haben" || a === "sein"),
  );
  const tr = (e.translations ?? [])
    .filter((t) => (t.lang_code ?? t.code) === "tr" && t.word)
    .map((t) => ({ word: t.word ?? "", sense: t.sense ?? t.sense_index ?? "" }));
  // Yalnız çoğul: tekil yalın biçim yok, yalın çoğul lemmanın kendisi, cins yok (Almanca Wiktionary tablosu).
  const pluralOnly =
    e.pos === "noun" &&
    genders.length === 0 &&
    forms.some((f) => has(f.tags, "nominative", "plural") && f.form === e.word) &&
    !forms.some((f) => has(f.tags, "nominative", "singular"));
  return { word: e.word ?? "", pos: e.pos ?? "", genders, plurals, pluralOnly, present, preterite, participle, aux, tr, forms: entryForms(e) };
}

// ---------------------------------------------------------------------------
// İki kaynağın karşılaştırılması (DE_SPEC 1.2, 13). de-build ve de-verify AYNI kuralı kullanır.
// ---------------------------------------------------------------------------

export type Grammar = {
  genders?: Gender[];
  plural?: string[];
  plural_none?: boolean;
  plural_only?: boolean;
  present?: Record<Person, string[]>;
  preterite?: string[];
  participle?: string[];
  aux?: Aux[];
};

export type Comparison = { ok: boolean; grammar: Grammar; problems: string[] };

const inter = (a: string[], b: string[]) => a.filter((x) => b.includes(x));
const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

/** Aynı lemma + POS için bütün girdileri birleştirir (Wiktionary'de bir kelimenin birden çok etimolojisi olabilir). */
function mergeEn(list: EnFacts[]): EnFacts {
  const first = list[0];
  const present: Partial<Record<Person, string[]>> = {};
  for (const p of PERSONS) {
    const v = uniq(list.flatMap((e) => e.present[p] ?? []));
    if (v.length) present[p] = v;
  }
  return {
    ...first,
    genders: uniq(list.flatMap((e) => e.genders)),
    plurals: uniq(list.flatMap((e) => e.plurals)),
    noPlural: list.every((e) => e.noPlural),
    pluralOnly: list.every((e) => e.pluralOnly),
    present,
    preterite: uniq(list.flatMap((e) => e.preterite)),
    participle: uniq(list.flatMap((e) => e.participle)),
    aux: uniq(list.flatMap((e) => e.aux)),
    glosses: list.flatMap((e) => e.glosses).slice(0, 6),
    excluded: list.every((e) => e.excluded),
    forms: uniq(list.flatMap((e) => e.forms)),
  };
}

function mergeDe(list: DeFacts[]): DeFacts {
  const first = list[0];
  const present: Partial<Record<Person, string[]>> = {};
  for (const p of PERSONS) {
    const v = uniq(list.flatMap((e) => e.present[p] ?? []));
    if (v.length) present[p] = v;
  }
  return {
    ...first,
    genders: uniq(list.flatMap((e) => e.genders)),
    plurals: uniq(list.flatMap((e) => e.plurals)),
    pluralOnly: list.some((e) => e.pluralOnly),
    present,
    preterite: uniq(list.flatMap((e) => e.preterite)),
    participle: uniq(list.flatMap((e) => e.participle)),
    aux: uniq(list.flatMap((e) => e.aux)),
    tr: list.flatMap((e) => e.tr),
    forms: uniq(list.flatMap((e) => e.forms)),
  };
}

export { mergeDe, mergeEn };

/**
 * İki kaynağı karşılaştırır. Sonuç alanları İngilizce Wiktionary değerlerinden, yalnızca Almanca Wiktionary ile
 * UYUŞANLAR alınır. Bir alan çelişirse ya da kaynaklardan birinde yoksa ok = false (DOĞRULANMADI).
 * Präsens wir/ihr/sie: Almanca Wiktionary'de yoksa İngilizce tablodan (tek kaynak, çelişki yok) alınır.
 */
/**
 * İsimde ana girdi: İngilizce Wiktionary'nin ilk girdisi (ilk etimoloji) ve aynı cinsli diğer girdileri.
 * Farklı cinsli eş yazımlılar (der Fall "durum" / das Fall "halat") ayrı kelimedir; bankaya yalnızca ana girdi girer.
 */
export function primaryEnGroup(pos: string, enList: EnFacts[]): EnFacts[] {
  if (pos !== "noun" || enList.length < 2) return enList;
  const key = (e: EnFacts) => [...e.genders].sort().join("/");
  const first = enList.find((e) => e.genders.length > 0) ?? enList[0];
  return enList.filter((e) => key(e) === key(first));
}

/** Dilbilgisi alanı olan türler; diğerlerinde iki kaynakta da bulunmak yeterlidir. */
export const GRAMMAR_POS = new Set(["noun", "verb"]);

/**
 * Almanca Wiktionary girdilerini seçer. İsim ve fiilde aynı POS şarttır. İşlev kelimelerinde iki çıkarım türü farklı
 * adlandırabilir (ör. "nicht": İngilizce adv, Almanca particle); bu türlerde aynı yazımlı her girdi kabul edilir.
 */
export function deEntriesFor(word: string, pos: string, byKey: Map<string, DeFacts[]>, byWord: Map<string, DeFacts[]>): DeFacts[] {
  const same = byKey.get(`${word}|${pos}`) ?? [];
  if (same.length || GRAMMAR_POS.has(pos)) return same;
  return (byWord.get(word) ?? []).filter((d) => !GRAMMAR_POS.has(d.pos));
}

export function compareFacts(pos: string, enList: EnFacts[], deList: DeFacts[]): Comparison {
  const problems: string[] = [];
  const grammar: Grammar = {};
  if (enList.length === 0) return { ok: false, grammar, problems: ["İngilizce Wiktionary'de lemma girdisi yok"] };
  if (deList.length === 0) return { ok: false, grammar, problems: ["Almanca Wiktionary'de lemma girdisi yok"] };
  const en = mergeEn(primaryEnGroup(pos, enList));
  let de = mergeDe(deList);

  if (pos === "noun" && en.pluralOnly) {
    if (de.pluralOnly) grammar.plural_only = true;
    else problems.push("yalnız çoğul: Almanca kaynakta doğrulanmadı");
    return { ok: problems.length === 0, grammar, problems };
  }

  if (pos === "noun") {
    // Eş yazımlı girdiler (ör. der Tag "gün" / das Tag "etiket") Almanca Wiktionary'de ayrı girdidir.
    // İngilizce kaynağın cinslerine uyan girdiler seçilir; seçilenlerin cinsleri birleşince İngilizce kaynağa eşit olmalı.
    // Aynı girdi içindeki cins çelişkisi yine DOĞRULANMADI olur.
    const matching = deList.filter((d) => d.genders.length > 0 && d.genders.every((g) => en.genders.includes(g)));
    if (matching.length > 0) de = mergeDe(matching);
    if (en.genders.length === 0) problems.push("cins: İngilizce kaynakta yok");
    else if (!sameSet(en.genders, de.genders)) problems.push(`cins çelişiyor: en=${en.genders.join("/")} de=${de.genders.join("/") || "-"}`);
    else grammar.genders = en.genders;

    if (en.plurals.length === 0 && de.plurals.length === 0) grammar.plural_none = true;
    else if (en.plurals.length === 0) problems.push(`çoğul: yalnızca Almanca kaynakta (${de.plurals.join(", ")})`);
    else if (de.plurals.length === 0) problems.push(`çoğul: yalnızca İngilizce kaynakta (${en.plurals.join(", ")})`);
    else {
      const agreed = inter(en.plurals, de.plurals);
      if (agreed.length === 0) problems.push(`çoğul çelişiyor: en=${en.plurals.join(", ")} de=${de.plurals.join(", ")}`);
      else grammar.plural = agreed;
    }
  }

  if (pos === "verb") {
    if (en.aux.length === 0 || de.aux.length === 0) problems.push("yardımcı fiil: kaynaklardan birinde yok");
    else if (!sameSet(en.aux, de.aux)) problems.push(`yardımcı fiil çelişiyor: en=${en.aux.join("/")} de=${de.aux.join("/")}`);
    else grammar.aux = en.aux;

    const pp = inter(en.participle, de.participle);
    if (pp.length === 0) problems.push(`Partizip II çelişiyor ya da yok: en=${en.participle.join(", ") || "-"} de=${de.participle.join(", ") || "-"}`);
    else grammar.participle = pp;

    const pret = inter(en.preterite, de.preterite);
    if (pret.length === 0) problems.push(`Präteritum çelişiyor ya da yok: en=${en.preterite.join(", ") || "-"} de=${de.preterite.join(", ") || "-"}`);
    else grammar.preterite = pret;

    const present = {} as Record<Person, string[]>;
    for (const p of PERSONS) {
      const e = en.present[p] ?? [];
      const d = de.present[p] ?? [];
      if (e.length === 0) {
        problems.push(`Präsens ${p}: İngilizce kaynakta yok`);
        continue;
      }
      if (d.length === 0) {
        if (p === "ich" || p === "du" || p === "er") problems.push(`Präsens ${p}: Almanca kaynakta yok`);
        else present[p] = e;
        continue;
      }
      const agreed = inter(e, d);
      if (agreed.length === 0) problems.push(`Präsens ${p} çelişiyor: en=${e.join(", ")} de=${d.join(", ")}`);
      else present[p] = agreed;
    }
    if (PERSONS.every((p) => present[p])) grammar.present = present;
  }

  return { ok: problems.length === 0, grammar, problems };
}
