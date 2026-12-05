import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { addDays, getStudyDate, startOfStudyDay } from "@/lib/time";
import { lastThreeCorrect, WEIGHT_LOOKBACK_DAYS, type WeightInput, wordWeight } from "@/lib/study/weighting";

// Zorluk ağırlığı için kelime istatistikleri (SPEC 5.11): son 14 gündeki yanlışlar ve son 3 cevap review_logs'tan,
// FSRS alanları user_words'ten.

type Db = SupabaseClient<Database>;

function fail(what: string, message: string): never {
  throw new Error(`${what}: ${message}`);
}

export type CardRow = { id: number; lapses: number; difficulty: number; stability: number };

const CHUNK = 200;

/** user_word_id → ağırlık girdisi. Geçmişi olmayan kartta yanlış 0, son 3 doğru değil. */
export async function loadWeightInputs(
  supabase: Db,
  userId: string,
  now: Date,
  cards: readonly CardRow[],
): Promise<Map<number, WeightInput>> {
  const since = startOfStudyDay(addDays(getStudyDate(now), -(WEIGHT_LOOKBACK_DAYS - 1))).getTime();
  const results = new Map<number, { at: string; result: string }[]>();
  const ids = cards.map((c) => c.id);
  for (let i = 0; i < ids.length; i += CHUNK) {
    const chunk = ids.slice(i, i + CHUNK);
    const { data, error } = await supabase
      .from("review_logs")
      .select("user_word_id, result, created_at")
      .eq("user_id", userId)
      .in("user_word_id", chunk)
      .not("result", "is", null);
    if (error) fail("Cevap geçmişi okunamadı", error.message);
    for (const r of data) {
      if (r.result === null) continue;
      const list = results.get(r.user_word_id) ?? [];
      list.push({ at: r.created_at, result: r.result });
      results.set(r.user_word_id, list);
    }
  }
  const out = new Map<number, WeightInput>();
  for (const c of cards) {
    const history = (results.get(c.id) ?? []).sort((a, b) => b.at.localeCompare(a.at));
    out.set(c.id, {
      wrongRecent: history.filter((h) => h.result === "wrong" && new Date(h.at).getTime() >= since).length,
      lapses: c.lapses,
      difficulty: c.difficulty,
      stability: c.stability,
      lastThreeCorrect: lastThreeCorrect(history.map((h) => h.result)),
    });
  }
  return out;
}

/** Kısayol: user_word_id → ağırlık. */
export async function loadWeights(supabase: Db, userId: string, now: Date, cards: readonly CardRow[]): Promise<Map<number, number>> {
  const inputs = await loadWeightInputs(supabase, userId, now, cards);
  return new Map([...inputs].map(([id, input]) => [id, wordWeight(input)]));
}
