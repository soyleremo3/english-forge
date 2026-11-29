import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadStudyWords } from "@/lib/new-words";
import { sentenceXp } from "@/lib/gamification";
import { orderSentenceWords, type SentenceInput, sentenceTaskProgress } from "@/lib/sentences";
import { planWordIds } from "@/lib/study/new-words-plan";
import { ensureStudyDay, loadSettings, loadToday, updateDayTasks } from "@/lib/study-days";
import type { Database } from "@/lib/supabase/database.types";
import { addDays, endOfStudyDay, getStudyDate, type IsoDate, startOfStudyDay } from "@/lib/time";
import { parseTasks } from "@/lib/today/tasks";
import { meaningsOf } from "@/lib/word-bank";

// Cümle kurma (SPEC 5.7): bugünün kelimeleri, bugün kurulan cümleler, kayıt ve görev ilerlemesi.

type Db = SupabaseClient<Database>;

function fail(what: string, message: string): never {
  throw new Error(`${what}: ${message}`);
}

export type SentenceWord = {
  wordId: number;
  lemma: string;
  pos: string | null;
  meanings: string[];
  example_en: string | null;
  example_tr: string | null;
  struggled: boolean;
};

export type SavedSentence = { id: number; wordId: number | null; lemma: string | null; text: string; createdAt: string };

export type SentencesState = {
  date: IsoDate;
  min: number;
  count: number;
  done: boolean;
  words: SentenceWord[];
  sentences: SavedSentence[];
  /** Kelimeler bugünün planından değil, son 7 günden geldi */
  fromRecent: boolean;
};

const RECENT_DAYS = 7;

/**
 * Bugünün kelimeleri: günün planındaki kelimeler ("zaten biliyorum" denenler plandan çıkmıştır).
 * Bugün plan yoksa son 7 günde tanıtılıp çalışılan kelimeler.
 */
async function todaysWordIds(supabase: Db, userId: string, date: IsoDate): Promise<{ ids: number[]; fromRecent: boolean }> {
  const day = await ensureStudyDay(supabase, userId, date);
  const plan = parseTasks(day.tasks).new_words?.plan;
  const ids = plan ? planWordIds(plan) : [];
  if (ids.length > 0) return { ids, fromRecent: false };

  const { data, error } = await supabase
    .from("user_words")
    .select("word_id, introduced_on")
    .eq("user_id", userId)
    .in("status", ["learning", "review"])
    .gte("introduced_on", addDays(date, -(RECENT_DAYS - 1)))
    .lte("introduced_on", date)
    .order("introduced_on", { ascending: false })
    .limit(40);
  if (error) fail("Son kelimeler okunamadı", error.message);
  return { ids: data.map((r) => r.word_id), fromRecent: true };
}

/** Bugün sınavda (grup sınavı, günlük test) yanlış yapılan kelimelerin user_word id'leri. */
async function struggledUserWordIds(supabase: Db, userId: string, date: IsoDate): Promise<Set<number>> {
  const { data, error } = await supabase
    .from("review_logs")
    .select("user_word_id")
    .eq("user_id", userId)
    .in("kind", ["group_quiz", "daily_test"])
    .eq("result", "wrong")
    .gte("created_at", startOfStudyDay(date).toISOString())
    .lt("created_at", endOfStudyDay(date).toISOString());
  if (error) fail("Sınav sonuçları okunamadı", error.message);
  return new Set(data.map((r) => r.user_word_id));
}

async function todaysSentences(supabase: Db, userId: string, date: IsoDate): Promise<SavedSentence[]> {
  const { data, error } = await supabase
    .from("sentences")
    .select("id, word_id, text, created_at, words(lemma)")
    .eq("user_id", userId)
    .gte("created_at", startOfStudyDay(date).toISOString())
    .lt("created_at", endOfStudyDay(date).toISOString())
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });
  if (error) fail("Cümleler okunamadı", error.message);
  return data.map((s) => ({
    id: s.id,
    wordId: s.word_id,
    lemma: s.words?.lemma ?? null,
    text: s.text,
    createdAt: s.created_at,
  }));
}

export async function loadSentencesState(supabase: Db, userId: string, now: Date): Promise<SentencesState> {
  const date = getStudyDate(now);
  const [settings, { ids, fromRecent }, struggled, sentences] = await Promise.all([
    loadSettings(supabase, userId),
    todaysWordIds(supabase, userId, date),
    struggledUserWordIds(supabase, userId, date),
    todaysSentences(supabase, userId, date),
  ]);
  const studyWords = await loadStudyWords(supabase, userId, ids);
  const struggledWordIds = new Set(studyWords.filter((w) => struggled.has(w.userWordId)).map((w) => w.wordId));
  const words = orderSentenceWords(
    studyWords.map((w) => ({
      wordId: w.wordId,
      lemma: w.lemma,
      pos: w.pos,
      meanings: meaningsOf(w),
      example_en: w.example_en,
      example_tr: w.example_tr,
    })),
    struggledWordIds,
  );
  const progress = sentenceTaskProgress(sentences.length, settings.min_sentences);
  return { date, min: settings.min_sentences, ...progress, words, sentences, fromRecent };
}

export type SaveSentenceResult = {
  sentence: SavedSentence;
  count: number;
  done: boolean;
  xpGained: number;
  dayJustCompleted: boolean;
};

/**
 * Cümleyi kaydeder (yalnızca bugünün kelimeleri için), Cümleler görevini günceller ve XP ekler.
 * Zorunlu sayıya ulaşınca görev tamamlanır; bütün zorunlu görevler bittiyse gün tamamlanır.
 */
export async function saveSentence(
  supabase: Db,
  userId: string,
  now: Date,
  input: SentenceInput,
): Promise<SaveSentenceResult> {
  const date = getStudyDate(now);
  const { ids } = await todaysWordIds(supabase, userId, date);
  if (!ids.includes(input.wordId)) fail("Kelime bugünün listesinde yok", String(input.wordId));

  const before = await loadToday(supabase, userId, now);

  const { data, error } = await supabase
    .from("sentences")
    .insert({ user_id: userId, word_id: input.wordId, text: input.text, created_at: now.toISOString() })
    .select("id, word_id, text, created_at, words(lemma)")
    .single();
  if (error) fail("Cümle kaydedilemedi", error.message);

  const all = await todaysSentences(supabase, userId, date);
  const progress = sentenceTaskProgress(all.length, before.settings.min_sentences);
  const xpGained = sentenceXp();
  await updateDayTasks(
    supabase,
    userId,
    date,
    (tasks) => ({ ...tasks, sentences: { done: progress.done || Boolean(tasks.sentences?.done), count: progress.count } }),
    { xpDelta: xpGained },
  );

  // Zorunlu görevlerin hepsi bittiyse gün burada tamamlanır.
  const after = await loadToday(supabase, userId, now);
  return {
    sentence: {
      id: data.id,
      wordId: data.word_id,
      lemma: data.words?.lemma ?? null,
      text: data.text,
      createdAt: data.created_at,
    },
    ...progress,
    xpGained,
    dayJustCompleted: before.day.completed_at === null && after.day.completed_at !== null,
  };
}
