import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DICTIONARY_DAILY_LIMIT, DICTIONARY_FEATURE, dictionaryCallsToday } from "@/lib/ai-budget";
import { type AiFailReason, runAiTask } from "@/lib/ai-task";
import {
  DICTIONARY_SENTENCE_MAX,
  type DictionaryEntry,
  dictionaryPrompt,
  dictionarySchema,
  dictionarySystem,
  mockDictionary,
} from "@/lib/prompts/dictionary";
import { appendNote, type DeckSource } from "@/lib/reading/deck-note";
import { guessLemma, normalizeWord, stemCandidates } from "@/lib/reading/stem";
import { loadSettings } from "@/lib/study-days";
import type { Database } from "@/lib/supabase/database.types";
import type { JsonValue } from "@/lib/supabase/json";
import { meaningsOf, RESET_CARD_FIELDS } from "@/lib/word-bank";
import { addManualWord, findVisibleWords } from "@/lib/word-bank-server";

// Okuyucuda kelimeye dokununca (SPEC 8.1): anlam önce kelime bankasından, sonra önbellekten (word_lookups),
// o da yoksa yapay zekâdan (günde en fazla 40 istek). "Desteme ekle" kelimeyi ertesi günün başına koyar.

type Db = SupabaseClient<Database>;

function fail(what: string, message: string): never {
  throw new Error(`${what}: ${message}`);
}

export type LookupInfo = {
  /** Anlamın geldiği yer */
  from: "bank" | "cache" | "ai";
  lemma: string;
  pos: string | null;
  meanings: string[];
  definition: string | null;
  /** Cümlenin Türkçesi (yalnızca yapay zekâ/önbellek) */
  sentenceTr: string | null;
  /** Kelime bankasındaki kelime (varsa) */
  wordId: number | null;
  /** Destede mi: öğreniliyor/tekrarda ya da bugünün planında */
  inDeck: boolean;
};

export type LookupResult =
  | { ok: true; info: LookupInfo }
  | { ok: false; reason: AiFailReason | "dictionary_limit" | "not_found" };

const DECK_STATUSES = new Set(["learning", "review", "suspended"]);

const cachedSchema = dictionarySchema.partial({ inappropriate: true, cefr: true });

function cleanWord(raw: string): string {
  return normalizeWord(raw.trim()).replace(/[^a-z'-]/g, "").slice(0, 60);
}

async function userWordState(supabase: Db, userId: string, wordId: number) {
  const { data, error } = await supabase
    .from("user_words")
    .select("id, status, introduced_on, custom_tr, notes")
    .eq("lang", "en")
    .eq("user_id", userId)
    .eq("word_id", wordId)
    .maybeSingle();
  if (error) fail("Kelime durumu okunamadı", error.message);
  return data;
}

function isInDeck(uw: { status: string; introduced_on: string | null } | null): boolean {
  if (!uw) return false;
  return DECK_STATUSES.has(uw.status) || (uw.status === "new" && uw.introduced_on !== null);
}

/** Kelime bankasında köklerden biri (kendi biçimi önce). */
async function bankLookup(supabase: Db, userId: string, word: string): Promise<LookupInfo | null> {
  const candidates = stemCandidates(word);
  const rows = await findVisibleWords(supabase, userId, candidates);
  const hit = candidates.map((c) => rows.find((r) => r.lemma === c)).find((r) => r !== undefined);
  if (!hit) return null;
  const uw = await userWordState(supabase, userId, hit.id);
  return {
    from: "bank",
    lemma: hit.lemma,
    pos: hit.pos,
    meanings: meaningsOf({ tr_meanings: hit.tr_meanings, custom_tr: uw?.custom_tr }),
    definition: hit.en_definition,
    sentenceTr: null,
    wordId: hit.id,
    inDeck: isInDeck(uw),
  };
}

async function cacheLookup(supabase: Db, userId: string, word: string): Promise<LookupInfo | null> {
  const candidates = stemCandidates(word);
  const { data, error } = await supabase
    .from("word_lookups")
    .select("lemma, data")
    .eq("user_id", userId)
    .in("lemma", candidates);
  if (error) fail("Sözlük önbelleği okunamadı", error.message);
  const row = candidates.map((c) => data.find((r) => r.lemma === c)).find((r) => r !== undefined);
  if (!row) return null;
  const parsed = cachedSchema.safeParse(row.data);
  if (!parsed.success) return null;
  return fromEntry("cache", parsed.data);
}

function fromEntry(from: "cache" | "ai", e: Pick<DictionaryEntry, "lemma" | "pos" | "meanings_tr" | "definition_en" | "sentence_tr">): LookupInfo {
  return {
    from,
    lemma: e.lemma.toLowerCase(),
    pos: e.pos,
    meanings: e.meanings_tr,
    definition: e.definition_en || null,
    sentenceTr: e.sentence_tr || null,
    wordId: null,
    inDeck: false,
  };
}

/**
 * Dokunulan kelimenin anlamı. Yapay zekâ cevabı kökü ve dokunulan biçimiyle önbelleğe yazılır;
 * aynı kelime için bir daha istek atılmaz.
 */
export async function lookupWord(
  supabase: Db,
  userId: string,
  now: Date,
  input: { word: string; sentence: string },
): Promise<LookupResult> {
  const word = cleanWord(input.word);
  if (!word) return { ok: false, reason: "not_found" };
  const bank = await bankLookup(supabase, userId, word);
  if (bank) return { ok: true, info: bank };
  const cached = await cacheLookup(supabase, userId, word);
  if (cached) return { ok: true, info: cached };

  const settings = await loadSettings(supabase, userId);
  if (!settings.ai_enabled) return { ok: false, reason: "disabled" };
  if ((await dictionaryCallsToday(supabase, userId, now)) >= DICTIONARY_DAILY_LIMIT) {
    return { ok: false, reason: "dictionary_limit" };
  }
  const prompt = { word, sentence: input.sentence.slice(0, DICTIONARY_SENTENCE_MAX) };
  const res = await runAiTask({
    supabase,
    userId,
    now,
    aiEnabled: true,
    feature: DICTIONARY_FEATURE,
    schema: dictionarySchema,
    system: dictionarySystem(settings.cefr),
    prompt: dictionaryPrompt(prompt),
    mock: () => mockDictionary(prompt),
  });
  if (!res.ok) return res;
  const entry = res.data;
  const lemma = guessLemma(entry.lemma) || word;
  const keys = [...new Set([lemma, word])];
  const { error } = await supabase.from("word_lookups").upsert(
    keys.map((k) => ({ user_id: userId, lemma: k, data: { ...entry, lemma } as unknown as JsonValue, created_at: now.toISOString() })),
    { onConflict: "user_id,lemma" },
  );
  if (error) console.error("Sözlük önbelleğe yazılamadı:", error.message);
  // Yapay zekânın verdiği kök kelime bankasında varsa (ör. "ran" → run) banka kaydı esas alınır.
  const inBank = lemma !== word ? await bankLookup(supabase, userId, lemma) : null;
  return { ok: true, info: inBank ? { ...inBank, sentenceTr: entry.sentence_tr || null } : fromEntry("ai", { ...entry, lemma }) };
}

export type AddToDeckResult =
  | { status: "created"; wordId: number }
  | { status: "prioritized"; wordId: number }
  | { status: "already"; wordId: number }
  | { status: "no_meaning" };


/**
 * "Desteme ekle" (SPEC 5.1, 8.1, 8.2):
 * - Kelime listede (ya da kullanıcının eklediklerinde) varsa ve henüz çalışılmadıysa (ya da seviye tespitinde
 *   "Biliyorum" denmişse) öne alınır: prioritized_at, kitaptaki cümle notlara.
 * - Öğreniliyor/tekrarda/bugünün planındaysa "zaten destende".
 * - Yoksa source='book' (videoda 'video', uygulamanın diğer yerlerinde 'manual', SPEC 5.10) olarak eklenir: örnek cümle kitaptaki/videodaki cümle, Türkçesi yapay zekâ çevirisi.
 */
export async function addToDeck(
  supabase: Db,
  userId: string,
  now: Date,
  input: { word: string; sentence: string; lookup: Pick<LookupInfo, "lemma" | "pos" | "meanings" | "definition" | "sentenceTr"> | null },
  source: DeckSource = "book",
  contextLabel?: string,
): Promise<AddToDeckResult> {
  const word = cleanWord(input.word);
  const sentence = input.sentence.trim().slice(0, DICTIONARY_SENTENCE_MAX);
  const candidates = [...new Set([...(input.lookup ? [input.lookup.lemma.toLowerCase()] : []), ...stemCandidates(word)])];
  const rows = await findVisibleWords(supabase, userId, candidates);
  const hit = candidates.map((c) => rows.find((r) => r.lemma === c)).find((r) => r !== undefined);

  if (hit) {
    const uw = await userWordState(supabase, userId, hit.id);
    if (isInDeck(uw)) return { status: "already", wordId: hit.id };
    const note = sentence ? appendNote(uw?.notes ?? null, sentence, source, contextLabel) : (uw?.notes ?? null);
    if (!uw) {
      const { error } = await supabase
        .from("user_words")
        .insert({ user_id: userId, word_id: hit.id, status: "new", prioritized_at: now.toISOString(), notes: note });
      if (error) fail("Kelime öne alınamadı", error.message);
    } else {
      const patch = uw.status === "known" ? { ...RESET_CARD_FIELDS } : { status: "new" as const, introduced_on: null };
      const { error } = await supabase
        .from("user_words")
        .update({ ...patch, prioritized_at: now.toISOString(), notes: note })
        .eq("id", uw.id)
        .eq("user_id", userId);
      if (error) fail("Kelime öne alınamadı", error.message);
    }
    return { status: "prioritized", wordId: hit.id };
  }

  const meanings = input.lookup?.meanings.filter((m) => m.trim()) ?? [];
  if (!input.lookup || meanings.length === 0) return { status: "no_meaning" };
  const created = await addManualWord(
    supabase,
    userId,
    {
      lemma: input.lookup.lemma || word,
      pos: input.lookup.pos,
      meanings,
      alternatives: [],
      definition: input.lookup.definition,
      exampleEn: sentence || null,
      exampleTr: input.lookup.sentenceTr,
      cefr: null,
    },
    source,
  );
  return created.status === "created" ? { status: "created", wordId: created.id } : { status: "already", wordId: created.id };
}

// ---------------------------------------------------------------------------
// Almanca (docs/DE_SPEC.md 10): yalnızca Almanca bankada; yapay zekâ adımı yok.
// ---------------------------------------------------------------------------

/** Almanca kelime: harfler (ä ö ü ß dahil) korunur, küçük harfe çevrilir. */
export function cleanGermanWord(raw: string): string {
  return raw
    .trim()
    .toLocaleLowerCase("de")
    .replace(/[^a-zäöüß-]/g, "")
    .slice(0, 60);
}

async function germanBankHit(supabase: Db, word: string) {
  const { data, error } = await supabase
    .from("words")
    .select("id, lemma, pos, tr_meanings, rank")
    .eq("lang", "de")
    .contains("de", { forms: [word] })
    .order("rank", { ascending: true })
    .limit(5);
  if (error) fail("Almanca kelime aranamadı", error.message);
  // Önce lemması tam eşleşen (ör. "sein" fiili), sonra sıklıkça önde gelen.
  return data.find((r) => r.lemma.toLocaleLowerCase("de") === word) ?? data[0] ?? null;
}

async function germanUserWord(supabase: Db, userId: string, wordId: number) {
  const { data, error } = await supabase
    .from("user_words")
    .select("id, status, introduced_on, custom_tr, notes")
    .eq("lang", "de")
    .eq("user_id", userId)
    .eq("word_id", wordId)
    .maybeSingle();
  if (error) fail("Almanca kelime durumu okunamadı", error.message);
  return data;
}

/** Dokunulan Almanca kelime: lemma ya da çekimli biçim (words.de.forms) ile bankada aranır. */
export async function lookupGermanWord(supabase: Db, userId: string, input: { word: string }): Promise<LookupResult> {
  const word = cleanGermanWord(input.word);
  if (!word) return { ok: false, reason: "not_found" };
  const hit = await germanBankHit(supabase, word);
  if (!hit) return { ok: false, reason: "not_found" };
  const uw = await germanUserWord(supabase, userId, hit.id);
  return {
    ok: true,
    info: {
      from: "bank",
      lemma: hit.lemma,
      pos: hit.pos,
      meanings: meaningsOf({ tr_meanings: hit.tr_meanings, custom_tr: uw?.custom_tr }),
      definition: null,
      sentenceTr: null,
      wordId: hit.id,
      inDeck: isInDeck(uw),
    },
  };
}

/**
 * Almanca "Desteme ekle": yalnızca bankadaki kelime öne alınır (elle Almanca kelime ekleme ilk sürümde yok).
 * Öne alınan kelime ertesi günün Almanca planında ilk sırada gelir.
 */
export async function addGermanToDeck(
  supabase: Db,
  userId: string,
  now: Date,
  input: { word: string; sentence: string },
  contextLabel?: string,
): Promise<AddToDeckResult> {
  const word = cleanGermanWord(input.word);
  const hit = word ? await germanBankHit(supabase, word) : null;
  if (!hit) return { status: "no_meaning" };
  const uw = await germanUserWord(supabase, userId, hit.id);
  if (isInDeck(uw)) return { status: "already", wordId: hit.id };
  const sentence = input.sentence.trim().slice(0, DICTIONARY_SENTENCE_MAX);
  const note = sentence ? appendNote(uw?.notes ?? null, sentence, "manual", contextLabel) : (uw?.notes ?? null);
  if (!uw) {
    const { error } = await supabase
      .from("user_words")
      .insert({ user_id: userId, word_id: hit.id, status: "new", prioritized_at: now.toISOString(), notes: note });
    if (error) fail("Almanca kelime öne alınamadı", error.message);
  } else {
    const patch = uw.status === "known" ? { ...RESET_CARD_FIELDS } : { status: "new" as const, introduced_on: null };
    const { error } = await supabase
      .from("user_words")
      .update({ ...patch, prioritized_at: now.toISOString(), notes: note })
      .eq("id", uw.id)
      .eq("user_id", userId);
    if (error) fail("Almanca kelime öne alınamadı", error.message);
  }
  return { status: "prioritized", wordId: hit.id };
}
