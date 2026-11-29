import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  clampPage,
  pageCount,
  PLACEMENT_MAX_RANK,
  PLACEMENT_PAGE_SIZE,
  type PlacementState,
  placementState,
} from "@/lib/placement";
import type { Database } from "@/lib/supabase/database.types";
import { RESET_CARD_FIELDS } from "@/lib/word-bank";

// Seviye tespiti (SPEC 5.2): sayfa verisi, kayıt ve davet kartı durumu.

type Db = SupabaseClient<Database>;

function fail(what: string, message: string): never {
  throw new Error(`${what}: ${message}`);
}

export type PlacementWord = {
  id: number;
  lemma: string;
  pos: string | null;
  meanings: string[];
  state: PlacementState;
};

export type PlacementPage = {
  page: number;
  pages: number;
  total: number;
  words: PlacementWord[];
};

/** Seviye tespitinde gösterilen kelimeler: NGSL, ilk 1.000, işlev kelimesi değil, anlamı dolu. */
function placementWordsQuery(supabase: Db) {
  return supabase
    .from("words")
    .select("id, lemma, pos, tr_meanings, rank", { count: "exact" })
    .eq("source", "ngsl")
    .eq("is_function_word", false)
    .lte("rank", PLACEMENT_MAX_RANK)
    .not("tr_meanings", "eq", "{}");
}

export async function loadPlacementPage(supabase: Db, userId: string, rawPage: unknown): Promise<PlacementPage> {
  // Önce toplamı al, sonra sayfayı sınırla.
  const { count, error: countError } = await placementWordsQuery(supabase).limit(1);
  if (countError) fail("Seviye tespiti kelimeleri sayılamadı", countError.message);
  const total = count ?? 0;
  const page = clampPage(rawPage, total);
  const from = (page - 1) * PLACEMENT_PAGE_SIZE;

  const { data, error } = await placementWordsQuery(supabase)
    .order("rank", { ascending: true })
    .order("id", { ascending: true })
    .range(from, from + PLACEMENT_PAGE_SIZE - 1);
  if (error) fail("Seviye tespiti kelimeleri okunamadı", error.message);

  const ids = data.map((w) => w.id);
  const states = new Map<number, { status: string; introduced_on: string | null; custom_tr: string[] | null }>();
  if (ids.length > 0) {
    const { data: rows, error: uwError } = await supabase
      .from("user_words")
      .select("word_id, status, introduced_on, custom_tr")
      .eq("user_id", userId)
      .in("word_id", ids);
    if (uwError) fail("Kelime durumları okunamadı", uwError.message);
    for (const r of rows) states.set(r.word_id, r);
  }

  return {
    page,
    pages: pageCount(total),
    total,
    words: data.map((w) => {
      const row = states.get(w.id);
      return {
        id: w.id,
        lemma: w.lemma,
        pos: w.pos,
        meanings: row?.custom_tr?.length ? row.custom_tr : w.tr_meanings,
        state: placementState(row),
      };
    }),
  };
}

/**
 * Bir sayfanın seçimlerini kaydeder:
 * - known: kaydı yoksa status='known' ile eklenir; dokunulmamış kayıt known olur. Kilitliler atlanır.
 * - unknown: daha önce known olan kelime sıfırlanır (kuyruğa geri döner).
 * Yalnızca seviye tespiti listesindeki kelimeler kabul edilir.
 */
export async function savePlacementChoices(
  supabase: Db,
  userId: string,
  input: { known: readonly number[]; unknown: readonly number[] },
): Promise<void> {
  const all = [...new Set([...input.known, ...input.unknown])];
  if (all.length === 0) return;

  const { data: valid, error: validError } = await placementWordsQuery(supabase).in("id", all);
  if (validError) fail("Kelimeler doğrulanamadı", validError.message);
  const allowed = new Set(valid.map((w) => w.id));

  const { data: rows, error: rowsError } = await supabase
    .from("user_words")
    .select("word_id, status, introduced_on")
    .eq("user_id", userId)
    .in("word_id", all);
  if (rowsError) fail("Kelime durumları okunamadı", rowsError.message);
  const existing = new Map(rows.map((r) => [r.word_id, r]));

  const known = input.known.filter((id) => allowed.has(id));
  const toInsert = known.filter((id) => !existing.has(id));
  const toUpdate = known.filter((id) => {
    const r = existing.get(id);
    return r !== undefined && placementState(r) === "unknown";
  });
  const toReset = input.unknown.filter((id) => allowed.has(id) && existing.get(id)?.status === "known");

  if (toInsert.length > 0) {
    const { error } = await supabase.from("user_words").upsert(
      toInsert.map((word_id) => ({ user_id: userId, word_id, status: "known" })),
      { onConflict: "user_id,word_id", ignoreDuplicates: true },
    );
    if (error) fail("Bilinen kelimeler kaydedilemedi", error.message);
  }
  if (toUpdate.length > 0) {
    const { error } = await supabase
      .from("user_words")
      .update({ status: "known" })
      .eq("user_id", userId)
      .eq("status", "new")
      .is("introduced_on", null)
      .in("word_id", toUpdate);
    if (error) fail("Bilinen kelimeler güncellenemedi", error.message);
  }
  if (toReset.length > 0) {
    const { error } = await supabase
      .from("user_words")
      .update(RESET_CARD_FIELDS)
      .eq("user_id", userId)
      .eq("status", "known")
      .in("word_id", toReset);
    if (error) fail("Kelimeler geri alınamadı", error.message);
  }
}

/** Seviye tespiti bitti ya da "Şimdilik geç" dendi: davet kartı bir daha çıkmaz. */
export async function markPlacementDone(supabase: Db, userId: string, now: Date): Promise<void> {
  const { error } = await supabase
    .from("profiles")
    .upsert({ user_id: userId, placement_done_at: now.toISOString() }, { onConflict: "user_id" });
  if (error) fail("Seviye tespiti durumu kaydedilemedi", error.message);
}

export async function isPlacementDone(supabase: Db, userId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from("profiles")
    .select("placement_done_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) fail("Profil okunamadı", error.message);
  return Boolean(data?.placement_done_at);
}
