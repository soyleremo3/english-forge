import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { runAiTask } from "@/lib/ai-task";
import { NON_ENGLISH_ERROR_SOURCES, categoryCounts, topCategories } from "@/lib/error-log";
import { loadErrorLog } from "@/lib/error-log-server";
import {
  mockVideoTopics,
  type VideoTopicsInput,
  videoTopicsPrompt,
  videoTopicsSchema,
  videoTopicsSystem,
} from "@/lib/prompts/video-topics";
import { loadSettings } from "@/lib/study-days";
import type { Database } from "@/lib/supabase/database.types";
import type { JsonValue } from "@/lib/supabase/json";
import { addDays, getStudyDate } from "@/lib/time";
import { parseTasks } from "@/lib/today/tasks";
import { acceptTopics, fallbackTopics, storedTopicsSchema, type TopicView, toTopicViews } from "./topics";

// "Bu hafta çalışman gereken 3 konu" (SPEC 8.2). Günde bir kez üretilir ve video_topics'e yazılır; aynı gün
// ikinci istek atılmaz. Yapay zekâ yalnızca konu + arama ifadesi döndürür; adres benzeri cevap reddedilir ve
// yedek listeye düşülür. Arama bağlantısını kod üretir (toTopicViews → searchUrl).

type Db = SupabaseClient<Database>;

export type TopicsState = { topics: TopicView[]; origin: "ai" | "fallback" } | null;

/** Bugün için önbellekteki öneriler (yoksa null). */
export async function loadTodayTopics(supabase: Db, userId: string, now: Date): Promise<TopicsState> {
  const { data, error } = await supabase
    .from("video_topics")
    .select("topics, origin")
    .eq("user_id", userId)
    .eq("study_date", getStudyDate(now))
    .maybeSingle();
  if (error) throw new Error(`Konu önerileri okunamadı: ${error.message}`);
  if (!data) return null;
  const parsed = storedTopicsSchema.safeParse(data.topics);
  if (!parsed.success) return null;
  return { topics: toTopicViews(parsed.data), origin: data.origin === "ai" ? "ai" : "fallback" };
}

async function weakSkills(supabase: Db, userId: string, now: Date): Promise<Omit<VideoTopicsInput, "categories" | "examples">> {
  const today = getStudyDate(now);
  const from = addDays(today, -6);
  const [days, reading] = await Promise.all([
    supabase.from("study_days").select("daily_test_score, tasks").eq("user_id", userId).gte("study_date", from).lte("study_date", today),
    supabase.from("reading_sessions").select("minutes").eq("user_id", userId).gte("study_date", from).lte("study_date", today),
  ]);
  if (days.error) throw new Error(`Günler okunamadı: ${days.error.message}`);
  if (reading.error) throw new Error(`Okuma süresi okunamadı: ${reading.error.message}`);
  const scores = days.data.map((d) => d.daily_test_score).filter((s): s is number => typeof s === "number");
  return {
    dailyTestAvg: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
    readingMinutes7d: reading.data.reduce((sum, r) => sum + r.minutes, 0),
    listening7d: days.data.reduce((sum, d) => sum + (parseTasks(d.tasks).listening?.count ?? 0), 0),
  };
}

/**
 * Bugünün önerilerini döner; yoksa üretir (yapay zekâ açıksa TEK istek, değilse yedek liste) ve kaydeder.
 */
export async function suggestTopics(supabase: Db, userId: string, now: Date): Promise<NonNullable<TopicsState>> {
  const cached = await loadTodayTopics(supabase, userId, now);
  if (cached) return cached;

  const entries = await loadErrorLog(supabase, userId, 200, { excludeSources: NON_ENGLISH_ERROR_SOURCES });
  const top = topCategories(entries, 3);
  const input: VideoTopicsInput = {
    categories: categoryCounts(entries).map((c) => ({ category: c.category, seen: c.seen })),
    examples: entries.slice(0, 8).map((e) => ({ original: e.original, corrected: e.corrected })),
    ...(await weakSkills(supabase, userId, now)),
  };

  const settings = await loadSettings(supabase, userId);
  const res = await runAiTask({
    supabase,
    userId,
    now,
    aiEnabled: settings.ai_enabled,
    feature: "video_topics",
    schema: videoTopicsSchema,
    system: videoTopicsSystem(settings.cefr),
    prompt: videoTopicsPrompt(input),
    mock: () => mockVideoTopics(input),
  });
  const accepted = res.ok ? acceptTopics(res.data) : null;
  if (res.ok && !accepted) console.error("Konu önerisi reddedildi: cevapta adres benzeri içerik vardı.");
  const topics = accepted ? accepted.topics : fallbackTopics(top);
  const origin = accepted ? "ai" : "fallback";

  const { error } = await supabase.from("video_topics").upsert(
    { user_id: userId, study_date: getStudyDate(now), topics: topics as unknown as JsonValue, origin, created_at: now.toISOString() },
    { onConflict: "user_id,study_date" },
  );
  if (error) console.error("Konu önerileri kaydedilemedi:", error.message);
  return { topics: toTopicViews(topics), origin };
}
