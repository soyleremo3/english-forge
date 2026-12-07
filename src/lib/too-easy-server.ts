import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { type KnownReason, tooEasyPatch, undoTooEasyPatch } from "@/lib/study/too-easy";

// "Çok kolay, bir daha sorma" (SPEC 5.2b): kelime known olur, önceki durum saklanır; "Geri al" aynen döndürür.
// FSRS alanlarına ve review_logs'a dokunulmaz. Bugünün planındaki kelime için new-words.ts (markWordKnown).

type Db = SupabaseClient<Database>;

function fail(what: string, message: string): never {
  throw new Error(`${what}: ${message}`);
}

type Row = { id: number; status: string; status_before_known: string | null };

async function loadRow(supabase: Db, userId: string, wordId: number): Promise<Row | null> {
  const { data, error } = await supabase
    .from("user_words")
    .select("id, status, status_before_known")
    .eq("lang", "en")
    .eq("user_id", userId)
    .eq("word_id", wordId)
    .maybeSingle();
  if (error) fail("Kelime okunamadı", error.message);
  return data;
}

/** Kelimeyi known yapar. Kaydı yoksa (hiç görülmemiş liste kelimesi) known olarak eklenir. */
export async function markTooEasy(
  supabase: Db,
  userId: string,
  now: Date,
  wordId: number,
  reason: KnownReason = "too_easy",
): Promise<void> {
  const row = await loadRow(supabase, userId, wordId);
  if (!row) {
    const patch = tooEasyPatch({ status: "new", status_before_known: null }, now, reason);
    const { error } = await supabase.from("user_words").insert({ user_id: userId, word_id: wordId, ...patch });
    if (error) fail("Kelime 'çok kolay' olarak işaretlenemedi", error.message);
    return;
  }
  const patch = tooEasyPatch(row, now, reason);
  if (!patch) return;
  const { error } = await supabase.from("user_words").update(patch).eq("id", row.id).eq("user_id", userId);
  if (error) fail("Kelime 'çok kolay' olarak işaretlenemedi", error.message);
}

/** "Geri al": önceki durumuna döndürür (bilinmiyorsa sıfırlar). Known değilse bir şey yapmaz. */
export async function undoTooEasy(supabase: Db, userId: string, wordId: number): Promise<void> {
  const row = await loadRow(supabase, userId, wordId);
  if (!row) return;
  const patch = undoTooEasyPatch(row);
  if (!patch) return;
  const { error } = await supabase.from("user_words").update(patch).eq("id", row.id).eq("user_id", userId).eq("status", "known");
  if (error) fail("'Çok kolay' geri alınamadı", error.message);
}
