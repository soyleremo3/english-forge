import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { runAiTask, type AiFailReason } from "@/lib/ai-task";
import { toLogItemsFromText } from "@/lib/error-log";
import { logErrors } from "@/lib/error-log-server";
import { readingMinuteXp } from "@/lib/gamification";
import {
  mockReadingSummary,
  type ReadingSummaryFeedback,
  readingSummaryPrompt,
  readingSummarySchema,
  readingSummarySystem,
} from "@/lib/prompts/reading-summary";
import { loadSettings, loadToday, updateDayTasks } from "@/lib/study-days";
import type { Database } from "@/lib/supabase/database.types";
import { getStudyDate } from "@/lib/time";
import { READING_TASK_MINUTES } from "@/lib/today/tasks";

// Okuma süresi, Bugün'deki "Okuma (15 dk)" görevi, okuma XP'si ve bölüm sonu özeti (SPEC 4, 6, 8.1).

type Db = SupabaseClient<Database>;

function fail(what: string, message: string): never {
  throw new Error(`${what}: ${message}`);
}

export type MinuteResult = {
  /** Dakika eklendi mi (son kayıttan 55 sn geçmediyse eklenmez: çok sekme, tekrarlanan istek) */
  added: boolean;
  minutesToday: number;
  xpGained: number;
  dayJustCompleted: boolean;
};

/**
 * Okunan bir dakikayı kaydeder (add_reading_minute RPC): okuma oturumu + kitabın toplam dakikası.
 * Eklendiyse günün okuma görevi (dakika sayısı, 15'te tamam) ve XP (dakika başı 1, günde en fazla 60) güncellenir.
 */
export async function addReadingMinute(supabase: Db, userId: string, bookId: string, now: Date): Promise<MinuteResult> {
  const date = getStudyDate(now);
  const { data, error } = await supabase.rpc("add_reading_minute", {
    p_book_id: bookId,
    p_date: date,
    p_now: now.toISOString(),
  });
  if (error) fail("Okuma süresi kaydedilemedi", error.message);
  const row = data[0];
  if (!row?.added) return { added: false, minutesToday: row?.minutes_today ?? 0, xpGained: 0, dayJustCompleted: false };

  const minutesToday = row.minutes_today;
  const xpGained = readingMinuteXp(minutesToday);
  let wasComplete = false;
  await updateDayTasks(
    supabase,
    userId,
    date,
    (tasks) => {
      const prev = tasks.reading ?? { done: false, count: 0 };
      return {
        ...tasks,
        reading: { done: prev.done || minutesToday >= READING_TASK_MINUTES, count: Math.max(prev.count, minutesToday) },
      };
    },
    { xpDelta: xpGained },
  );
  // Gün yalnızca görev 15 dakikada tamamlandığında kapanabilir; her dakika tam yükleme yapılmaz.
  let dayJustCompleted = false;
  if (minutesToday === READING_TASK_MINUTES) {
    const { data: before } = await supabase
      .from("study_days")
      .select("completed_at")
      .eq("user_id", userId)
      .eq("study_date", date)
      .maybeSingle();
    wasComplete = before?.completed_at != null;
    const after = await loadToday(supabase, userId, now);
    dayJustCompleted = !wasComplete && after.day.completed_at !== null;
  }
  return { added: true, minutesToday, xpGained, dayJustCompleted };
}

/** Bugün okunan dakika (bütün kitaplar). */
export async function readingMinutesToday(supabase: Db, userId: string, now: Date): Promise<number> {
  const { data, error } = await supabase
    .from("reading_sessions")
    .select("minutes")
    .eq("user_id", userId)
    .eq("study_date", getStudyDate(now));
  if (error) fail("Okuma süresi okunamadı", error.message);
  return data.reduce((sum, r) => sum + r.minutes, 0);
}

export type SummaryResult = { ok: true; feedback: ReadingSummaryFeedback } | { ok: false; reason: AiFailReason };

/** Bölüm sonu özeti (TEK istek). Özet saklanmaz; hatalar hata defterine (source='reading') yazılır. */
export async function checkReadingSummary(
  supabase: Db,
  userId: string,
  now: Date,
  input: { chapter: string; summary: string },
): Promise<SummaryResult> {
  const settings = await loadSettings(supabase, userId);
  const res = await runAiTask({
    supabase,
    userId,
    now,
    aiEnabled: settings.ai_enabled,
    feature: "reading_summary",
    schema: readingSummarySchema,
    system: readingSummarySystem(settings.cefr),
    prompt: readingSummaryPrompt(input),
    mock: () => mockReadingSummary(input),
  });
  if (!res.ok) return res;
  const feedback: ReadingSummaryFeedback = res.data.inappropriate
    ? { ...res.data, corrected: "", errors: [] }
    : res.data;
  await logErrors(supabase, "reading", toLogItemsFromText(feedback.errors, input.summary), now);
  return { ok: true, feedback };
}
