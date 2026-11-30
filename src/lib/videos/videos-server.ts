import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { type AiFailReason, runAiTask } from "@/lib/ai-task";
import { toLogItemsFromText } from "@/lib/error-log";
import { logErrors } from "@/lib/error-log-server";
import { videoXp } from "@/lib/gamification";
import {
  mockVideoSummary,
  type VideoSummaryFeedback,
  videoSummaryPrompt,
  videoSummarySchema,
  videoSummarySystem,
} from "@/lib/prompts/video-summary";
import { loadSettings, loadToday, updateDayTasks } from "@/lib/study-days";
import type { Database, Json } from "@/lib/supabase/database.types";
import { findCatalogItem } from "./catalog";
import { fetchYouTubeTitle } from "./oembed-server";
import { checkLearnedText, LEARNED_LIMITS } from "./video";
import { parseYouTubeUrl, playlistUrl, type YouTubeParseError } from "./youtube";

// Video kütüphanesi (SPEC 8.2): kendi bağlantıların, katalogdan izlenenler, "Ne öğrendin?", Dinleme görevi.

type Db = SupabaseClient<Database>;
export type VideoRow = Database["public"]["Tables"]["videos"]["Row"];

function fail(what: string, message: string): never {
  throw new Error(`${what}: ${message}`);
}

export async function listVideos(supabase: Db, userId: string): Promise<VideoRow[]> {
  const { data, error } = await supabase
    .from("videos")
    .select("*")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(200);
  if (error) fail("Videolar okunamadı", error.message);
  return data;
}

export async function getVideo(supabase: Db, userId: string, id: string): Promise<VideoRow | null> {
  const { data, error } = await supabase.from("videos").select("*").eq("user_id", userId).eq("id", id).maybeSingle();
  if (error) fail("Video okunamadı", error.message);
  return data;
}

export type AddVideoResult =
  | { ok: true; id: string; existed: boolean; title: string }
  | { ok: false; error: YouTubeParseError };

/** Kendi YouTube bağlantını ekler. Başlık oEmbed'den; gelmezse yazdığın başlık ya da "YouTube videosu". */
export async function addUserVideo(
  supabase: Db,
  userId: string,
  now: Date,
  input: { url: string; title?: string | null; fallbackTitle: string },
): Promise<AddVideoResult> {
  const parsed = parseYouTubeUrl(input.url);
  if (!parsed.ok) return parsed;
  const { ref } = parsed;

  const { data: existing, error: exError } = await supabase
    .from("videos")
    .select("id, title")
    .eq("user_id", userId)
    .eq("url", ref.url)
    .maybeSingle();
  if (exError) fail("Video okunamadı", exError.message);
  if (existing) return { ok: true, id: existing.id, existed: true, title: existing.title };

  const typed = input.title?.trim().slice(0, LEARNED_LIMITS.titleMax) || null;
  const title = (await fetchYouTubeTitle(ref)) ?? typed ?? input.fallbackTitle;
  const { data, error } = await supabase
    .from("videos")
    .insert({
      user_id: userId,
      source: "user",
      kind: ref.kind,
      youtube_id: ref.videoId,
      list_id: ref.listId,
      title,
      url: ref.url,
      created_at: now.toISOString(),
      updated_at: now.toISOString(),
    })
    .select("id")
    .single();
  if (error) fail("Video eklenemedi", error.message);
  return { ok: true, id: data.id, existed: false, title };
}

/** Katalogdaki bir öğeyi izlemeye başlar: kullanıcının videos kaydı (catalog_key ile tek) açılır ya da bulunur. */
export async function openCatalogVideo(supabase: Db, userId: string, now: Date, key: string): Promise<string | null> {
  const item = findCatalogItem(key);
  if (!item) return null;
  const { data: existing, error: exError } = await supabase
    .from("videos")
    .select("id")
    .eq("user_id", userId)
    .eq("catalog_key", key)
    .maybeSingle();
  if (exError) fail("Video okunamadı", exError.message);
  if (existing) return existing.id;
  const { data, error } = await supabase
    .from("videos")
    .upsert(
      {
        user_id: userId,
        source: "catalog",
        catalog_key: item.key,
        kind: "playlist",
        list_id: item.list,
        title: item.title,
        url: playlistUrl(item.list),
        level: item.level,
        tags: item.tags,
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      },
      { onConflict: "user_id,catalog_key" },
    )
    .select("id")
    .single();
  if (error) fail("Video açılamadı", error.message);
  return data.id;
}

export async function deleteVideo(supabase: Db, userId: string, id: string): Promise<void> {
  const { error } = await supabase.from("videos").delete().eq("user_id", userId).eq("id", id);
  if (error) fail("Video silinemedi", error.message);
}

export type LearnedFeedback = { ok: true; feedback: VideoSummaryFeedback } | { ok: false; reason: AiFailReason };

export type SaveLearnedResult =
  | {
      ok: true;
      /** Bu yazı Dinleme görevini tamamlayacak uzunlukta mıydı (2+ cümle, 15+ kelime) */
      completesTask: boolean;
      xpGained: number;
      dayJustCompleted: boolean;
      feedback: LearnedFeedback;
    }
  | { ok: false; error: "too_short" | "too_long" | "not_found" };

/**
 * "Ne öğrendin?" (SPEC 8.2): yazı videos.summary'ye kaydedilir, Dinleme görevi güncellenir (+20 XP günde bir kez).
 * Yapay zekâ açıksa TEK istekte kontrol edilir; geri bildirim videos.ai_feedback'e, hatalar hata defterine
 * (source='video'). Yapay zekâ kapalı/hatalıysa yazı yine kaydedilir, görev yine tamamlanır.
 */
export async function saveLearned(
  supabase: Db,
  userId: string,
  now: Date,
  input: { id: string; text: string },
): Promise<SaveLearnedResult> {
  const checked = checkLearnedText(input.text);
  if (!checked.ok) return checked;
  const video = await getVideo(supabase, userId, input.id);
  if (!video) return { ok: false, error: "not_found" };

  const before = await loadToday(supabase, userId, now);
  const { error } = await supabase
    .from("videos")
    .update({ summary: checked.text, ai_feedback: null, watched_at: now.toISOString(), updated_at: now.toISOString() })
    .eq("user_id", userId)
    .eq("id", video.id);
  if (error) fail("Yazı kaydedilemedi", error.message);

  const prev = before.tasks.listening ?? { done: false, count: 0 };
  const firstDone = checked.completesTask && !prev.done;
  const xpGained = videoXp(firstDone);
  await updateDayTasks(
    supabase,
    userId,
    before.date,
    (tasks) => ({ ...tasks, listening: { done: prev.done || checked.completesTask, count: prev.count + 1 } }),
    { xpDelta: xpGained },
  );
  const after = await loadToday(supabase, userId, now);

  const feedback = await checkLearned(supabase, userId, now, video, checked.text);
  return {
    ok: true,
    completesTask: checked.completesTask,
    xpGained,
    dayJustCompleted: before.day.completed_at === null && after.day.completed_at !== null,
    feedback,
  };
}

async function checkLearned(supabase: Db, userId: string, now: Date, video: VideoRow, text: string): Promise<LearnedFeedback> {
  const settings = await loadSettings(supabase, userId);
  const input = { title: video.title, text };
  const res = await runAiTask({
    supabase,
    userId,
    now,
    aiEnabled: settings.ai_enabled,
    feature: "video_summary",
    schema: videoSummarySchema,
    system: videoSummarySystem(settings.cefr),
    prompt: videoSummaryPrompt(input, LEARNED_LIMITS.maxChars),
    mock: () => mockVideoSummary(input),
  });
  if (!res.ok) return res;
  const feedback: VideoSummaryFeedback = res.data.inappropriate ? { ...res.data, corrected: "", errors: [] } : res.data;
  const { error } = await supabase
    .from("videos")
    .update({ ai_feedback: feedback as unknown as Json })
    .eq("user_id", userId)
    .eq("id", video.id);
  if (error) console.error("Video geri bildirimi kaydedilemedi:", error.message);
  await logErrors(supabase, "video", toLogItemsFromText(feedback.errors, text), now);
  return { ok: true, feedback };
}

/** Kaydedilmiş geri bildirim (sayfa yeniden açılınca). */
export function storedFeedback(row: Pick<VideoRow, "ai_feedback">): VideoSummaryFeedback | null {
  const parsed = videoSummarySchema.safeParse(row.ai_feedback);
  return parsed.success ? parsed.data : null;
}
