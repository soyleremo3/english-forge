import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { ensureStudyDay, updateDayTasks } from "@/lib/study-days";
import { getStudyDate, type IsoDate } from "@/lib/time";
import { parseTasks } from "@/lib/today/tasks";
import {
  QUICK_CHECK,
  type QuickCheckOffer,
  type QuickCheckOutcome,
  quickCheckOffer,
  quickCheckOutcome,
  snoozeUntil,
} from "@/lib/study/too-easy";

// Hızlı kontrol ("Bunları biliyor musun?", SPEC 5.2a): son yeni kelimelerin çoğu "çok kolay" geliyorsa kuyruk
// başındaki 20 kelimeyi tek listede işaretletir. Kurallar src/lib/study/too-easy.ts'te.

type Db = SupabaseClient<Database>;

function fail(what: string, message: string): never {
  throw new Error(`${what}: ${message}`);
}

export type QuickCheckWord = { id: number; lemma: string; pos: string | null; tr_meanings: string[] };

/** Bugün ekranı için öneri durumu. */
export async function loadQuickCheckOffer(supabase: Db, userId: string, now: Date): Promise<QuickCheckOffer> {
  const date = getStudyDate(now);
  const [recentRes, profileRes, day] = await Promise.all([
    supabase
      .from("user_words")
      .select("known_reason")
      .eq("lang", "en")
      .eq("user_id", userId)
      .not("introduced_on", "is", null)
      .order("introduced_on", { ascending: false })
      .order("id", { ascending: false })
      .limit(QUICK_CHECK.window),
    supabase.from("profiles").select("placement_completed_at, quick_check_snooze_until").eq("user_id", userId).maybeSingle(),
    ensureStudyDay(supabase, userId, date),
  ]);
  if (recentRes.error) fail("Son kelimeler okunamadı", recentRes.error.message);
  if (profileRes.error) fail("Profil okunamadı", profileRes.error.message);
  return quickCheckOffer({
    recent: recentRes.data,
    placementCompleted: Boolean(profileRes.data?.placement_completed_at),
    snoozeUntil: profileRes.data?.quick_check_snooze_until ?? null,
    today: date,
    roundsToday: parseTasks(day.tasks).quick_check?.rounds ?? 0,
  });
}

/** Kuyruk başındaki 20 dokunulmamış NGSL kelimesi (bugünün planı ve devredenler zaten dokunulmuş sayılır). */
export async function loadQuickCheckWords(supabase: Db): Promise<QuickCheckWord[]> {
  const { data, error } = await supabase.rpc("next_fresh_words", { p_limit: QUICK_CHECK.size });
  if (error) fail("Kuyruk okunamadı", error.message);
  return data.map((w) => ({ id: w.id, lemma: w.lemma, pos: w.pos, tr_meanings: w.tr_meanings }));
}

/**
 * Bir turu kaydeder: "Biliyorum" denen dokunulmamış NGSL kelimeleri known (known_reason='quick_check') olur,
 * diğerleri kuyruktaki sırasında kalır. Günün tur sayısı artar; az bilinirse öneri 7 gün durur.
 */
export async function saveQuickCheck(
  supabase: Db,
  userId: string,
  now: Date,
  input: { shown: readonly number[]; known: readonly number[] },
): Promise<QuickCheckOutcome & { known: number; total: number }> {
  const date = getStudyDate(now);
  const shown = [...new Set(input.shown)];
  if (shown.length === 0 || shown.length > QUICK_CHECK.size) fail("Geçersiz liste", String(shown.length));
  const knownSet = new Set(input.known.filter((id) => shown.includes(id)));

  // Yalnızca liste kelimeleri (NGSL, işlev kelimesi değil).
  const { data: valid, error: validError } = await supabase
    .from("words")
    .select("id")
    .eq("lang", "en")
    .eq("source", "ngsl")
    .eq("is_function_word", false)
    .in("id", shown);
  if (validError) fail("Kelimeler doğrulanamadı", validError.message);
  const allowed = new Set(valid.map((w) => w.id));
  const known = [...knownSet].filter((id) => allowed.has(id));

  if (known.length > 0) {
    const { data: rows, error: rowsError } = await supabase
      .from("user_words")
      .select("word_id, status, introduced_on")
      .eq("lang", "en")
      .eq("user_id", userId)
      .in("word_id", known);
    if (rowsError) fail("Kelime durumları okunamadı", rowsError.message);
    const existing = new Map(rows.map((r) => [r.word_id, r]));
    const patch = { status: "known" as const, known_reason: "quick_check" as const, known_at: now.toISOString(), status_before_known: "new" as const };

    const toInsert = known.filter((id) => !existing.has(id));
    if (toInsert.length > 0) {
      const { error } = await supabase
        .from("user_words")
        .upsert(toInsert.map((word_id) => ({ user_id: userId, word_id, ...patch })), {
          onConflict: "user_id,word_id",
          ignoreDuplicates: true,
        });
      if (error) fail("Bilinen kelimeler kaydedilemedi", error.message);
    }
    // Çakışma kuralı (SPEC 5.2): yalnızca dokunulmamış kayıt değişir.
    const toUpdate = known.filter((id) => existing.has(id));
    if (toUpdate.length > 0) {
      const { error } = await supabase
        .from("user_words")
        .update({ ...patch, prioritized_at: null })
        .eq("user_id", userId)
        .eq("status", "new")
        .is("introduced_on", null)
        .in("word_id", toUpdate);
      if (error) fail("Bilinen kelimeler güncellenemedi", error.message);
    }
  }

  let rounds = 0;
  await updateDayTasks(supabase, userId, date, (t) => {
    rounds = (t.quick_check?.rounds ?? 0) + 1;
    return { ...t, quick_check: { rounds } };
  });
  const outcome = quickCheckOutcome(known.length, shown.length, rounds, date);
  if (outcome.next === "stop") await setSnooze(supabase, userId, outcome.snoozeUntil);
  return { ...outcome, known: known.length, total: shown.length };
}

/** "Şimdi değil": bugün dahil 3 gün öneri yok. */
export async function snoozeQuickCheck(supabase: Db, userId: string, now: Date): Promise<void> {
  await setSnooze(supabase, userId, snoozeUntil(getStudyDate(now)));
}

async function setSnooze(supabase: Db, userId: string, until: IsoDate): Promise<void> {
  const { error } = await supabase.from("profiles").update({ quick_check_snooze_until: until }).eq("user_id", userId);
  if (error) fail("Öneri ertelenemedi", error.message);
}
