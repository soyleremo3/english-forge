import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { clampPage, nextSavedPage, pageCount, placementState, type PlacementStatus, resumePage } from "@/lib/placement";
import type { PlacementPage } from "@/lib/placement-server";
import type { Database } from "@/lib/supabase/database.types";
import { type DeGender, displayLemma, isDePos } from "@/lib/de/word";
import { RESET_CARD_FIELDS } from "@/lib/word-bank";

// Almanca seviye tespiti (docs/DE_SPEC.md 16): bankanın sıklık sırasına göre ilk 300 kelimesi, sayfa başı 30.
// İngilizce seviye tespitinin (placement-server.ts) kuralları; yalnızca lang='de' satırlarına dokunur.

type Db = SupabaseClient<Database>;

export const DE_PLACEMENT_SIZE = 300;
export const DE_PLACEMENT_PAGE_SIZE = 30;

function fail(what: string, message: string): never {
  throw new Error(`${what}: ${message}`);
}

type Row = { id: number; lemma: string; pos: string | null; de: unknown };

/** Listedeki kelimeler (sıra sabit: sıklık sırası, sonra kimlik). */
async function placementWords(supabase: Db): Promise<Row[]> {
  const { data, error } = await supabase
    .from("words")
    .select("id, lemma, pos, de")
    .eq("lang", "de")
    .eq("source", "de_core")
    .order("rank", { ascending: true })
    .order("id", { ascending: true })
    .limit(DE_PLACEMENT_SIZE);
  if (error) fail("Almanca seviye tespiti kelimeleri okunamadı", error.message);
  return data;
}

function shown(row: Row): { lemma: string; meanings: string[] } {
  const de = (row.de ?? {}) as { genders?: DeGender[] | null; plural_only?: boolean; meanings?: { text: string }[] };
  const lemma = isDePos(row.pos)
    ? displayLemma({ pos: row.pos, lemma: row.lemma, genders: de.genders ?? null, pluralOnly: de.plural_only === true })
    : row.lemma;
  return { lemma, meanings: Array.isArray(de.meanings) ? de.meanings.map((m) => m.text) : [] };
}

export async function loadDePlacementPage(supabase: Db, userId: string, rawPage: unknown): Promise<PlacementPage> {
  const all = await placementWords(supabase);
  const total = all.length;
  const page = clampPage(rawPage, total, DE_PLACEMENT_PAGE_SIZE);
  const from = (page - 1) * DE_PLACEMENT_PAGE_SIZE;
  const rows = all.slice(from, from + DE_PLACEMENT_PAGE_SIZE);

  const states = new Map<number, { status: string; introduced_on: string | null }>();
  if (rows.length > 0) {
    const { data, error } = await supabase
      .from("user_words")
      .select("word_id, status, introduced_on")
      .eq("lang", "de")
      .eq("user_id", userId)
      .in(
        "word_id",
        rows.map((r) => r.id),
      );
    if (error) fail("Almanca kelime durumları okunamadı", error.message);
    for (const r of data) states.set(r.word_id, r);
  }
  return {
    page,
    pages: pageCount(total, DE_PLACEMENT_PAGE_SIZE),
    total,
    words: rows.map((r) => ({ id: r.id, pos: r.pos, ...shown(r), state: placementState(states.get(r.id)) })),
  };
}

/** Bir sayfanın seçimleri (İngilizceyle aynı kural): known ekle/güncelle, eski known'u "bilmiyorum"la sıfırla. */
export async function saveDePlacementChoices(
  supabase: Db,
  userId: string,
  input: { known: readonly number[]; unknown: readonly number[] },
  now: Date,
): Promise<void> {
  const all = [...new Set([...input.known, ...input.unknown])];
  if (all.length === 0) return;
  const allowed = new Set((await placementWords(supabase)).map((w) => w.id));
  const knownPatch = { status: "known" as const, known_reason: "placement" as const, known_at: now.toISOString() };

  const { data: rows, error: rowsError } = await supabase
    .from("user_words")
    .select("word_id, status, introduced_on")
    .eq("lang", "de")
    .eq("user_id", userId)
    .in("word_id", all);
  if (rowsError) fail("Almanca kelime durumları okunamadı", rowsError.message);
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
      toInsert.map((word_id) => ({ user_id: userId, word_id, ...knownPatch, status_before_known: "new" as const })),
      { onConflict: "user_id,word_id", ignoreDuplicates: true },
    );
    if (error) fail("Almanca bilinen kelimeler kaydedilemedi", error.message);
  }
  if (toUpdate.length > 0) {
    const { error } = await supabase
      .from("user_words")
      .update({ ...knownPatch, status_before_known: "new" })
      .eq("user_id", userId)
      .eq("lang", "de")
      .eq("status", "new")
      .is("introduced_on", null)
      .in("word_id", toUpdate);
    if (error) fail("Almanca bilinen kelimeler güncellenemedi", error.message);
  }
  if (toReset.length > 0) {
    const { error } = await supabase
      .from("user_words")
      .update(RESET_CARD_FIELDS)
      .eq("user_id", userId)
      .eq("lang", "de")
      .eq("status", "known")
      .in("word_id", toReset);
    if (error) fail("Almanca kelimeler geri alınamadı", error.message);
  }
}

async function readProfile(supabase: Db, userId: string) {
  const { data, error } = await supabase
    .from("profiles")
    .select("de_placement_page, de_placement_completed_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) fail("Profil okunamadı", error.message);
  return { savedPage: data?.de_placement_page ?? null, completedAt: data?.de_placement_completed_at ?? null };
}

const PAGES = pageCount(DE_PLACEMENT_SIZE, DE_PLACEMENT_PAGE_SIZE);

/** Kaldığı sayfa: geri gidince azalmaz. */
export async function recordDePlacementPage(supabase: Db, userId: string, visited: number): Promise<void> {
  const { savedPage } = await readProfile(supabase, userId);
  const next = nextSavedPage(savedPage, visited, PAGES);
  if (next === savedPage) return;
  const { error } = await supabase.from("profiles").upsert({ user_id: userId, de_placement_page: next }, { onConflict: "user_id" });
  if (error) fail("Almanca seviye tespiti sayfası kaydedilemedi", error.message);
}

export async function completeDePlacement(supabase: Db, userId: string, now: Date): Promise<void> {
  const { error } = await supabase
    .from("profiles")
    .upsert({ user_id: userId, de_placement_completed_at: now.toISOString(), de_placement_page: PAGES }, { onConflict: "user_id" });
  if (error) fail("Almanca seviye tespiti durumu kaydedilemedi", error.message);
}

export async function getDePlacementStatus(supabase: Db, userId: string): Promise<PlacementStatus> {
  const { savedPage, completedAt } = await readProfile(supabase, userId);
  const completed = completedAt !== null;
  const nextPage = resumePage(savedPage, null, PAGES, DE_PLACEMENT_PAGE_SIZE);
  return { completed, started: savedPage !== null, nextPage, donePages: completed ? PAGES : nextPage - 1, pages: PAGES };
}
