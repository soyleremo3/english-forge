import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AiAttempt } from "@/lib/ai";
import type { Database } from "@/lib/supabase/database.types";
import { getStudyDate } from "@/lib/time";

// Yapay zekâ günlük bütçesi (SPEC 3, 7.1, 13): her model denemesi ai_usage'a yazılır,
// günün deneme sayısı AI_DAILY_LIMIT'e (varsayılan 150) ulaşınca yeni istek yapılmaz.

type Db = SupabaseClient<Database>;

export const DEFAULT_AI_DAILY_LIMIT = 150;

export function aiDailyLimit(raw: string | undefined = process.env.AI_DAILY_LIMIT): number {
  const n = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_AI_DAILY_LIMIT;
}

/** Günlük bütçe doldu. */
export class AiBudgetError extends Error {
  constructor() {
    super("Günlük yapay zekâ bütçesi doldu.");
    this.name = "AiBudgetError";
  }
}

export type AiLastFailure = { reason: string; at: string; statusCode: number | null };

/** Bugünkü son başarısız deneme (Ayarlar'daki sayaç altında gösterilir; SPEC 3). */
export async function lastAiFailureToday(supabase: Db, userId: string, now: Date): Promise<AiLastFailure | null> {
  const { data, error } = await supabase
    .from("ai_usage")
    .select("reason, status_code, created_at")
    .eq("user_id", userId)
    .eq("day", getStudyDate(now))
    .eq("ok", false)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !data) return null;
  return { reason: data.reason ?? "error", at: data.created_at, statusCode: data.status_code };
}

export async function aiCallsToday(supabase: Db, userId: string, now: Date): Promise<number> {
  const { count, error } = await supabase
    .from("ai_usage")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("day", getStudyDate(now));
  if (error) throw new Error(`Yapay zekâ kullanımı okunamadı: ${error.message}`);
  return count ?? 0;
}

/** Okuyucu sözlüğünün günlük istek sınırı (SPEC 8.1); genel sınırın (AI_DAILY_LIMIT) içinde sayılır. */
export const DICTIONARY_DAILY_LIMIT = 40;
export const DICTIONARY_FEATURE = "dictionary";

/** Bugünkü sözlük isteği (model denemesi) sayısı. */
export async function dictionaryCallsToday(supabase: Db, userId: string, now: Date): Promise<number> {
  const { count, error } = await supabase
    .from("ai_usage")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("day", getStudyDate(now))
    .eq("feature", DICTIONARY_FEATURE);
  if (error) throw new Error(`Sözlük kullanımı okunamadı: ${error.message}`);
  return count ?? 0;
}

/**
 * Bütçe uygunsa `run`'ı çalıştırır; `run`'a verilen onAttempt her denemeyi ai_usage'a yazar.
 * Bütçe doluysa AiBudgetError fırlatır.
 */
export async function withAiBudget<T>(
  supabase: Db,
  userId: string,
  now: Date,
  feature: string,
  run: (onAttempt: (attempt: AiAttempt) => Promise<void>) => Promise<T>,
): Promise<T> {
  if ((await aiCallsToday(supabase, userId, now)) >= aiDailyLimit()) throw new AiBudgetError();
  const day = getStudyDate(now);
  return run(async (attempt) => {
    if (!attempt.ok) {
      // Sunucu loguna tek satır (SPEC 7.1): anahtar ve istem metni yazılmaz.
      console.warn(`[ai] ${feature} ${attempt.model} ${attempt.reason ?? "error"} ${attempt.statusCode ?? "-"}`);
    }
    await supabase.from("ai_usage").insert({
      user_id: userId,
      day,
      feature,
      model: attempt.model,
      ok: attempt.ok,
      reason: attempt.ok ? null : (attempt.reason ?? "error"),
      status_code: attempt.ok ? null : (attempt.statusCode ?? null),
      error_message: attempt.ok ? null : (attempt.message ?? null),
      created_at: now.toISOString(),
    });
  });
}
