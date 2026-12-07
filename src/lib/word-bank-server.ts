import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { type AiFailReason, runAiTask } from "@/lib/ai-task";
import { type CardFields, recallProbability } from "@/lib/fsrs";
import { ENRICH_WORDS_SYSTEM, enrichWordsPrompt, enrichWordsSchema } from "@/lib/prompts/enrich-words";
import type { StudyLang } from "@/lib/lang";
import type { Settings } from "@/lib/settings";
import type { Database } from "@/lib/supabase/database.types";
import { getStudyDate } from "@/lib/time";
import {
  addedSince,
  addUnique,
  BANK_PAGE_SIZE,
  type BankQuery,
  type BankStatus,
  bankStatus,
  isUserWordSource,
  type ExportRow,
  meaningsOf,
  RESET_CARD_FIELDS,
  toSearchPattern,
  type UserWordSource,
} from "@/lib/word-bank";
import { type AiWord, isFunctionWord } from "@/lib/words/enriched-word";

// Kelime bankası (SPEC 5.8): arama, detay, düzenleme, askıya alma, sıfırlama, elle ekleme, dışa aktarma.

type Db = SupabaseClient<Database>;
type UserWordRow = Database["public"]["Tables"]["user_words"]["Row"];
type WordRow = Database["public"]["Tables"]["words"]["Row"];

function fail(what: string, message: string): never {
  throw new Error(`${what}: ${message}`);
}

export type BankRow = {
  id: number;
  lemma: string;
  pos: string | null;
  meanings: string[];
  source: string;
  cefr: string | null;
  status: BankStatus;
  due: string | null;
  introducedOn: string | null;
  example_en: string | null;
  example_tr: string | null;
};

type SearchRow = Database["public"]["Functions"]["search_words"]["Returns"][number];

function toBankRow(r: SearchRow): BankRow {
  // RPC tipleri null olabilecek kolonları null'suz üretir; burada açıkça null kabul edilir.
  const n = <T,>(v: T) => (v ?? null) as T | null;
  return {
    id: r.id,
    lemma: r.lemma,
    pos: n(r.pos),
    meanings: meaningsOf({ tr_meanings: r.tr_meanings ?? [], custom_tr: n(r.custom_tr) }),
    source: r.source,
    cefr: n(r.cefr),
    status: r.status as BankStatus,
    due: n(r.due),
    introducedOn: n(r.introduced_on),
    example_en: n(r.example_en),
    example_tr: n(r.example_tr),
  };
}

function searchArgs(query: BankQuery, now: Date, limit: number, offset: number, lang: StudyLang = "en") {
  const since = addedSince(query.added, getStudyDate(now));
  return {
    p_lang: lang,
    p_q: toSearchPattern(query.q) ?? undefined,
    p_status: query.status,
    p_source: query.source,
    p_cefr: query.cefr,
    p_added_since: since ?? undefined,
    p_sort: query.sort,
    p_limit: limit,
    p_offset: offset,
  };
}

export async function searchBank(
  supabase: Db,
  query: BankQuery,
  now: Date,
  /** Kelimeler sayfasındaki EN | DE seçici (DE_SPEC 14); varsayılan İngilizce */
  lang: StudyLang = "en",
): Promise<{ rows: BankRow[]; total: number; pages: number }> {
  const { data, error } = await supabase.rpc(
    "search_words",
    searchArgs(query, now, BANK_PAGE_SIZE, (query.page - 1) * BANK_PAGE_SIZE, lang),
  );
  if (error) fail("Kelimeler aranamadı", error.message);
  const total = data[0]?.total_count ?? 0;
  return { rows: data.map(toBankRow), total, pages: Math.max(1, Math.ceil(total / BANK_PAGE_SIZE)) };
}

const EXPORT_CHUNK = 200;
const EXPORT_MAX = 10_000;

/** Filtreye uyan bütün kelimeler (sayfasız), dışa aktarma için. */
export async function exportBankRows(supabase: Db, query: BankQuery, now: Date): Promise<ExportRow[]> {
  const out: ExportRow[] = [];
  for (let offset = 0; offset < EXPORT_MAX; offset += EXPORT_CHUNK) {
    const { data, error } = await supabase.rpc("search_words", searchArgs(query, now, EXPORT_CHUNK, offset));
    if (error) fail("Kelimeler okunamadı", error.message);
    for (const r of data.map(toBankRow)) {
      out.push({
        lemma: r.lemma,
        pos: r.pos,
        meanings: r.meanings,
        status: r.status,
        due: r.due,
        cefr: r.cefr,
        source: r.source,
        example_en: r.example_en,
        example_tr: r.example_tr,
      });
    }
    if (data.length < EXPORT_CHUNK) break;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Kelime detayı
// ---------------------------------------------------------------------------

export type HistoryEntry = {
  id: number;
  createdAt: string;
  kind: string;
  direction: string | null;
  answer: string | null;
  result: string | null;
  rating: number | null;
};

export type WordDetail = {
  word: WordRow;
  userWord: UserWordRow | null;
  status: BankStatus;
  meanings: string[];
  isOwnManual: boolean;
  sentences: { id: number; text: string; createdAt: string }[];
  history: HistoryEntry[];
  nextReview: string | null;
  recall: number | null;
};

function cardFields(uw: UserWordRow): CardFields | null {
  if (!uw.due) return null;
  return {
    due: uw.due,
    stability: uw.stability,
    difficulty: uw.difficulty,
    elapsed_days: uw.elapsed_days,
    scheduled_days: uw.scheduled_days,
    learning_steps: uw.learning_steps,
    reps: uw.reps,
    lapses: uw.lapses,
    state: uw.state,
    last_review: uw.last_review,
  };
}

/** Kelimeyi okur; başka kullanıcının elle eklediği kelime görünmez (null). */
async function loadWord(supabase: Db, userId: string, wordId: number): Promise<WordRow | null> {
  const { data, error } = await supabase.from("words").select("*").eq("lang", "en").eq("id", wordId).maybeSingle();
  if (error) fail("Kelime okunamadı", error.message);
  if (!data) return null;
  if (isUserWordSource(data.source) && data.created_by !== userId) return null;
  return data;
}

async function loadUserWord(supabase: Db, userId: string, wordId: number): Promise<UserWordRow | null> {
  const { data, error } = await supabase
    .from("user_words")
    .select("*")
    .eq("lang", "en")
    .eq("user_id", userId)
    .eq("word_id", wordId)
    .maybeSingle();
  if (error) fail("Kelime durumu okunamadı", error.message);
  return data;
}

export async function loadWordDetail(
  supabase: Db,
  userId: string,
  wordId: number,
  now: Date,
  settings: Pick<Settings, "desired_retention">,
): Promise<WordDetail | null> {
  const word = await loadWord(supabase, userId, wordId);
  if (!word) return null;
  const userWord = await loadUserWord(supabase, userId, wordId);

  const [sentencesRes, historyRes] = await Promise.all([
    supabase
      .from("sentences")
      .select("id, text, created_at")
      .eq("user_id", userId)
      .eq("word_id", wordId)
      .order("created_at", { ascending: false })
      .limit(50),
    userWord
      ? supabase
          .from("review_logs")
          .select("id, created_at, kind, direction, answer, result, rating")
          .eq("user_id", userId)
          .eq("user_word_id", userWord.id)
          .order("created_at", { ascending: false })
          .limit(100)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (sentencesRes.error) fail("Cümleler okunamadı", sentencesRes.error.message);
  if (historyRes.error) fail("Geçmiş okunamadı", historyRes.error.message);

  const fields = userWord ? cardFields(userWord) : null;
  const studying = userWord?.status === "learning" || userWord?.status === "review";
  return {
    word,
    userWord,
    status: bankStatus(userWord),
    meanings: meaningsOf({ tr_meanings: word.tr_meanings, custom_tr: userWord?.custom_tr }),
    isOwnManual: isUserWordSource(word.source) && word.created_by === userId,
    sentences: sentencesRes.data.map((s) => ({ id: s.id, text: s.text, createdAt: s.created_at })),
    history: (historyRes.data ?? []).map((h) => ({
      id: h.id,
      createdAt: h.created_at,
      kind: h.kind,
      direction: h.direction,
      answer: h.answer,
      result: h.result,
      rating: h.rating,
    })),
    nextReview: studying ? (userWord?.due ?? null) : null,
    recall: fields && studying ? recallProbability(fields, now, { retention: settings.desired_retention }) : null,
  };
}

/**
 * Kullanıcının bu kelime için kaydı; yoksa "dokunulmamış" bir kayıt açılır (status='new', introduced_on boş).
 * Böyle bir kayıt kelimeyi kuyruktan çıkarmaz (next_fresh_words), NGSL sırası korunur.
 */
async function ensureUserWord(supabase: Db, userId: string, wordId: number): Promise<UserWordRow> {
  const existing = await loadUserWord(supabase, userId, wordId);
  if (existing) return existing;
  const { error } = await supabase
    .from("user_words")
    .upsert({ user_id: userId, word_id: wordId, status: "new" }, { onConflict: "user_id,word_id", ignoreDuplicates: true });
  if (error) fail("Kelime kaydı açılamadı", error.message);
  const row = await loadUserWord(supabase, userId, wordId);
  if (!row) fail("Kelime kaydı açılamadı", String(wordId));
  return row;
}

async function requireWord(supabase: Db, userId: string, wordId: number): Promise<WordRow> {
  const word = await loadWord(supabase, userId, wordId);
  if (!word) fail("Kelime bulunamadı", String(wordId));
  return word;
}

/** Anlamları düzenler: elle eklenen kelimede katalog kaydı, liste kelimesinde kullanıcının özel anlamları. */
export async function updateMeanings(supabase: Db, userId: string, wordId: number, meanings: string[]): Promise<void> {
  const word = await requireWord(supabase, userId, wordId);
  if (isUserWordSource(word.source)) {
    const { error } = await supabase.from("words").update({ tr_meanings: meanings }).eq("id", wordId).eq("created_by", userId);
    if (error) fail("Anlamlar kaydedilemedi", error.message);
    return;
  }
  await ensureUserWord(supabase, userId, wordId);
  const same = meanings.length === word.tr_meanings.length && meanings.every((m, i) => m === word.tr_meanings[i]);
  const { error } = await supabase
    .from("user_words")
    .update({ custom_tr: same ? null : meanings })
    .eq("user_id", userId)
    .eq("word_id", wordId);
  if (error) fail("Anlamlar kaydedilemedi", error.message);
}

/** Kabul edilen İngilizce alternatif (TR→EN sorularında doğru sayılır). */
export async function addAlternative(supabase: Db, userId: string, wordId: number, alternative: string): Promise<void> {
  const word = await requireWord(supabase, userId, wordId);
  const uw = await ensureUserWord(supabase, userId, wordId);
  if (word.lemma.toLowerCase() === alternative || word.en_alternatives.some((a) => a.toLowerCase() === alternative)) return;
  const { error } = await supabase
    .from("user_words")
    .update({ accepted_answers_en: addUnique(uw.accepted_answers_en, alternative) })
    .eq("id", uw.id)
    .eq("user_id", userId);
  if (error) fail("Alternatif eklenemedi", error.message);
}

export async function removeAlternative(supabase: Db, userId: string, wordId: number, alternative: string): Promise<void> {
  const uw = await loadUserWord(supabase, userId, wordId);
  if (!uw) return;
  const { error } = await supabase
    .from("user_words")
    .update({ accepted_answers_en: uw.accepted_answers_en.filter((a) => a.toLowerCase() !== alternative.toLowerCase()) })
    .eq("id", uw.id)
    .eq("user_id", userId);
  if (error) fail("Alternatif silinemedi", error.message);
}

/** Askıya alınan kelime ne yeni kelime kuyruğunda ne tekrarda görünür. */
export async function setSuspended(supabase: Db, userId: string, wordId: number, suspended: boolean): Promise<void> {
  await requireWord(supabase, userId, wordId);
  const uw = await ensureUserWord(supabase, userId, wordId);
  if (suspended) {
    if (uw.status === "known" || uw.status === "suspended") return;
    const { error } = await supabase.from("user_words").update({ status: "suspended" }).eq("id", uw.id).eq("user_id", userId);
    if (error) fail("Kelime askıya alınamadı", error.message);
    return;
  }
  if (uw.status !== "suspended") return;
  // Askıdan çıkınca: kartı varsa FSRS durumuna göre, yoksa dokunulmamış "yeni" olarak döner.
  const status = uw.reps > 0 ? (uw.state === 2 ? "review" : "learning") : "new";
  const { error } = await supabase
    .from("user_words")
    .update(status === "new" ? { status, introduced_on: null } : { status })
    .eq("id", uw.id)
    .eq("user_id", userId);
  if (error) fail("Kelime askıdan çıkarılamadı", error.message);
}

/** Sıfırla: kelime hiç görülmemiş gibi olur; özel anlamlar, alternatifler ve geçmiş korunur. */
export async function resetWord(supabase: Db, userId: string, wordId: number): Promise<void> {
  await requireWord(supabase, userId, wordId);
  const { error } = await supabase.from("user_words").update(RESET_CARD_FIELDS).eq("user_id", userId).eq("word_id", wordId);
  if (error) fail("Kelime sıfırlanamadı", error.message);
}

// ---------------------------------------------------------------------------
// Elle kelime ekleme
// ---------------------------------------------------------------------------

export type ManualWordInput = {
  lemma: string;
  pos: string | null;
  meanings: string[];
  alternatives: string[];
  definition: string | null;
  exampleEn: string | null;
  exampleTr: string | null;
  cefr: string | null;
};

export type AddManualResult = { status: "created"; id: number } | { status: "exists"; id: number };

/** Liste kelimeleri (NGSL/NAWL) ve kullanıcının kendi eklediği kelimeler içinde bu lemma'lardan biri. */
export async function findVisibleWords(
  supabase: Db,
  userId: string,
  lemmas: readonly string[],
): Promise<{ id: number; lemma: string; source: string; tr_meanings: string[]; pos: string | null; en_definition: string | null }[]> {
  if (lemmas.length === 0) return [];
  const { data, error } = await supabase
    .from("words")
    .select("id, lemma, source, tr_meanings, pos, en_definition, rank")
    .eq("lang", "en")
    .in("lemma", [...lemmas])
    .or(`source.in.(ngsl,nawl),created_by.eq.${userId}`)
    .order("rank", { ascending: true, nullsFirst: false });
  if (error) fail("Kelime kontrol edilemedi", error.message);
  return data;
}

/**
 * Elle (ya da okuyucudan source='book', videodan source='video') kelime ekler. Aynı kelime listede (NGSL/NAWL) ya da kullanıcının
 * eklediklerinde varsa onu döner. Yeni kelime ertesi günün yeni kelimelerinde ilk sırada gelir (SPEC 5.1).
 */
export async function addManualWord(
  supabase: Db,
  userId: string,
  input: ManualWordInput,
  source: UserWordSource = "manual",
): Promise<AddManualResult> {
  const lemma = input.lemma.trim().toLowerCase();
  const existing = await findVisibleWords(supabase, userId, [lemma]);
  if (existing[0]) return { status: "exists", id: existing[0].id };

  const { data, error } = await supabase
    .from("words")
    .insert({
      source,
      created_by: userId,
      lemma,
      pos: input.pos,
      tr_meanings: input.meanings,
      en_alternatives: input.alternatives,
      en_definition: input.definition,
      example_en: input.exampleEn,
      example_tr: input.exampleTr,
      cefr: input.cefr,
      is_function_word: false,
    })
    .select("id")
    .single();
  if (error) fail("Kelime eklenemedi", error.message);

  const { error: uwError } = await supabase
    .from("user_words")
    .insert({ user_id: userId, word_id: data.id, status: "new" });
  if (uwError) fail("Kelime kuyruğa eklenemedi", uwError.message);
  return { status: "created", id: data.id };
}

/**
 * Yapay zekâ ile kart alanlarını doldurur (SPEC 5.8): Türkçe anlamlar, alternatifler, tanım, örnek, CEFR.
 * Ayar, günlük bütçe (AI_DAILY_LIMIT) ve ai_usage kaydı runAiTask'te.
 */
export async function suggestWordFields(
  supabase: Db,
  userId: string,
  now: Date,
  aiEnabled: boolean,
  lemma: string,
): Promise<
  { ok: true; word: (AiWord & { is_function_word: boolean }) | null } | { ok: false; reason: AiFailReason }
> {
  const res = await runAiTask({
    supabase,
    userId,
    now,
    aiEnabled,
    feature: "word_enrich",
    schema: enrichWordsSchema,
    system: ENRICH_WORDS_SYSTEM,
    prompt: enrichWordsPrompt([lemma]),
    mock: () => ({
      words: [
        {
          lemma,
          pos: "noun" as const,
          tr_meanings: ["sahte anlam"],
          en_alternatives: [],
          en_definition: "a test definition",
          example_en: `This is a ${lemma}.`,
          example_tr: "Bu bir deneme.",
          cefr: "B1" as const,
        },
      ],
    }),
  });
  if (!res.ok) return res;
  const word = res.data.words.find((w) => w.lemma.toLowerCase() === lemma.toLowerCase()) ?? res.data.words[0];
  if (!word) return { ok: true, word: null };
  return { ok: true, word: { ...word, is_function_word: isFunctionWord(word.lemma, word.pos) } };
}
