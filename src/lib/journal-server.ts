import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { type AiFailReason, runAiTask } from "@/lib/ai-task";
import { toLogItemsFromText } from "@/lib/error-log";
import { logErrors } from "@/lib/error-log-server";
import { journalXp } from "@/lib/gamification";
import { countWords, isAllowedEntryDate, type JournalInput, journalTaskProgress, wantsBand } from "@/lib/journal";
import { randomTopic } from "@/lib/journal-topics";
import {
  type JournalFeedback,
  journalFeedbackPrompt,
  journalFeedbackSchema,
  journalFeedbackSystem,
  mockJournalFeedback,
} from "@/lib/prompts/journal-feedback";
import { journalTopicPrompt, journalTopicSchema, journalTopicSystem, mockJournalTopic } from "@/lib/prompts/journal-topic";
import { loadSettings, loadToday, updateDayTasks } from "@/lib/study-days";
import type { Database, Json } from "@/lib/supabase/database.types";
import { getStudyDate, type IsoDate } from "@/lib/time";

// Günlük ve serbest yazı (SPEC 7.3): kayıt, görev + XP, yapay zekâ geri bildirimi (tek istek), konu önerisi.

type Db = SupabaseClient<Database>;

/** Yapay zekâya gönderilecek öğrenilen kelime sayısı üst sınırı (istem boyutu). */
const KNOWN_WORDS_LIMIT = 150;

export type JournalListItem = {
  id: number;
  entryDate: IsoDate;
  title: string;
  wordCount: number;
  sentToAi: boolean;
  hasFeedback: boolean;
  excerpt: string;
};

export type JournalEntry = {
  id: number;
  entryDate: IsoDate;
  title: string;
  body: string;
  wordCount: number;
  sentToAi: boolean;
  feedback: JournalFeedback | null;
  createdAt: string;
};

function fail(what: string, detail: string): never {
  throw new Error(`${what}: ${detail}`);
}

function parseFeedback(raw: unknown): JournalFeedback | null {
  const parsed = journalFeedbackSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export async function listJournalEntries(supabase: Db, userId: string, limit = 100): Promise<JournalListItem[]> {
  const { data, error } = await supabase
    .from("journal_entries")
    .select("id, entry_date, title, body, word_count, sent_to_ai, ai_feedback")
    .eq("user_id", userId)
    .order("entry_date", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit);
  if (error) fail("Yazılar okunamadı", error.message);
  return data.map((r) => ({
    id: r.id,
    entryDate: r.entry_date,
    title: r.title,
    wordCount: r.word_count,
    sentToAi: r.sent_to_ai,
    hasFeedback: r.ai_feedback !== null,
    excerpt: r.body.slice(0, 140),
  }));
}

export async function getJournalEntry(supabase: Db, userId: string, id: number): Promise<JournalEntry | null> {
  const { data, error } = await supabase
    .from("journal_entries")
    .select("id, entry_date, title, body, word_count, sent_to_ai, ai_feedback, created_at")
    .eq("user_id", userId)
    .eq("id", id)
    .maybeSingle();
  if (error) fail("Yazı okunamadı", error.message);
  if (!data) return null;
  return {
    id: data.id,
    entryDate: data.entry_date,
    title: data.title,
    body: data.body,
    wordCount: data.word_count,
    sentToAi: data.sent_to_ai,
    feedback: parseFeedback(data.ai_feedback),
    createdAt: data.created_at,
  };
}

export type FeedbackStatus = { ok: true } | { ok: false; reason: AiFailReason } | null;

export type SaveJournalResult = {
  id: number;
  xpGained: number;
  dayJustCompleted: boolean;
  /** null: yapay zekâya gönderilmedi (anahtar kapalı) */
  feedback: FeedbackStatus;
};

/**
 * Yazıyı kaydeder, Günlük yazı görevini günceller (50+ kelime → tamam, +30 XP günde bir kez).
 * "Yapay zekâya gönder" açıksa geri bildirim aynı akışta TEK istekle alınır; kapalıysa metin yapay zekâya hiç gitmez.
 */
export async function saveJournalEntry(supabase: Db, userId: string, now: Date, input: JournalInput): Promise<SaveJournalResult> {
  const today = getStudyDate(now);
  if (!isAllowedEntryDate(input.date, today)) fail("Geçersiz tarih", input.date);
  const wordCount = countWords(input.body);
  const before = await loadToday(supabase, userId, now);

  const { data, error } = await supabase
    .from("journal_entries")
    .insert({
      user_id: userId,
      entry_date: input.date,
      title: input.title,
      body: input.body,
      word_count: wordCount,
      created_at: now.toISOString(),
      updated_at: now.toISOString(),
    })
    .select("id")
    .single();
  if (error) fail("Yazı kaydedilemedi", error.message);

  const progress = journalTaskProgress(before.tasks.journal, wordCount);
  const xpGained = journalXp(progress.firstDone);
  await updateDayTasks(
    supabase,
    userId,
    today,
    (tasks) => ({ ...tasks, journal: { done: progress.done, count: progress.count } }),
    { xpDelta: xpGained },
  );
  const after = await loadToday(supabase, userId, now);

  const feedback = input.sendToAi ? await requestJournalFeedback(supabase, userId, now, data.id) : null;
  return {
    id: data.id,
    xpGained,
    dayJustCompleted: before.day.completed_at === null && after.day.completed_at !== null,
    feedback,
  };
}

/** Öğrenilen kelimeler (öğrenme/tekrar durumunda), en son çalışılanlar önce. */
async function knownLemmas(supabase: Db, userId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from("user_words")
    .select("words(lemma)")
    .eq("lang", "en")
    .eq("user_id", userId)
    .in("status", ["learning", "review"])
    .order("last_review", { ascending: false, nullsFirst: false })
    .limit(KNOWN_WORDS_LIMIT);
  if (error) fail("Kelimeler okunamadı", error.message);
  return data.flatMap((r) => (r.words?.lemma ? [r.words.lemma] : []));
}

/**
 * Kaydedilmiş bir yazının geri bildirimini alır (TEK istek). Sonuç ai_feedback'e yazılır, hatalar hata defterine.
 * Zaten geri bildirimi olan yazı için yeniden istek yapılmaz.
 */
export async function requestJournalFeedback(supabase: Db, userId: string, now: Date, id: number): Promise<FeedbackStatus> {
  const entry = await getJournalEntry(supabase, userId, id);
  if (!entry) fail("Yazı bulunamadı", String(id));
  if (entry.feedback) return { ok: true };

  const settings = await loadSettings(supabase, userId);
  const withBand = wantsBand(entry.wordCount);
  const input = {
    title: entry.title,
    text: entry.body,
    known_words: settings.ai_enabled ? await knownLemmas(supabase, userId) : [],
  };
  const res = await runAiTask({
    supabase,
    userId,
    now,
    aiEnabled: settings.ai_enabled,
    feature: "journal_feedback",
    schema: journalFeedbackSchema,
    system: journalFeedbackSystem(settings.cefr, withBand),
    prompt: journalFeedbackPrompt(input),
    mock: () => mockJournalFeedback(input, withBand),
  });
  if (!res.ok) return res;

  // Band yalnızca 150 kelimeyi geçen yazıda gösterilir (model yine de döndürse bile atılır).
  const feedback: JournalFeedback = res.data.inappropriate
    ? { ...res.data, corrected: "", errors: [], better_words: [], band: null }
    : { ...res.data, band: withBand ? res.data.band : null };

  const { data, error } = await supabase
    .from("journal_entries")
    .update({ ai_feedback: feedback as unknown as Json, sent_to_ai: true, updated_at: now.toISOString() })
    .eq("user_id", userId)
    .eq("id", id)
    .is("ai_feedback", null)
    .select("id");
  if (error) fail("Geri bildirim kaydedilemedi", error.message);
  // Aynı anda iki istek geldiyse hatalar yalnızca bir kez deftere yazılır.
  if (data.length > 0) await logErrors(supabase, "journal", toLogItemsFromText(feedback.errors, entry.body), now);
  return { ok: true };
}

export type TopicResult = { topic: string; source: "ai" | "list" };

/** "Konu öner": yapay zekâ açıksa ondan, değilse (ya da hata verirse) 100 konuluk listeden. */
export async function suggestJournalTopic(
  supabase: Db,
  userId: string,
  now: Date,
  recent: readonly string[],
): Promise<TopicResult> {
  const settings = await loadSettings(supabase, userId);
  if (settings.ai_enabled) {
    const res = await runAiTask({
      supabase,
      userId,
      now,
      aiEnabled: true,
      feature: "journal_topic",
      schema: journalTopicSchema,
      system: journalTopicSystem(settings.cefr),
      prompt: journalTopicPrompt(recent.slice(0, 10)),
      mock: mockJournalTopic,
    });
    if (res.ok) return { topic: res.data.topic, source: "ai" };
  }
  return { topic: randomTopic(recent), source: "list" };
}
