import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { type AiFailReason, runAiTask } from "@/lib/ai-task";
import { loadStudyWords } from "@/lib/new-words";
import { type ErrorLogItem, toLogItems } from "@/lib/error-log";
import { logErrors } from "@/lib/error-log-server";
import { sentenceAiBonusXp, sentenceXp } from "@/lib/gamification";
import {
  mockSentenceCheck,
  type SentenceCheckItem,
  type SentenceCheckResult,
  sentenceCheckPrompt,
  sentenceCheckSchema,
  sentenceCheckSystem,
  sentenceResultSchema,
} from "@/lib/prompts/sentence-check";
import { orderSentenceWords, SENTENCE_CHECK_BATCH, type SentenceInput, sentenceTaskProgress } from "@/lib/sentences";
import { planWordIds } from "@/lib/study/new-words-plan";
import { ensureStudyDay, loadSettings, loadToday, updateDayTasks } from "@/lib/study-days";
import type { Database, Json } from "@/lib/supabase/database.types";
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

/** Yapay zekâ geri bildirimi (sentences.ai_feedback). Hatalar hata defteri (SPEC 7.4) gelene kadar burada saklanır. */
export type SentenceFeedback = Omit<SentenceCheckResult, "id">;

export type SavedSentence = {
  id: number;
  wordId: number | null;
  lemma: string | null;
  text: string;
  createdAt: string;
  /** Yapay zekâ kontrol ettiyse geri bildirimi; etmediyse null */
  feedback: SentenceFeedback | null;
};

const feedbackSchema = sentenceResultSchema.omit({ id: true });

function parseFeedback(raw: unknown): SentenceFeedback | null {
  if (raw === null || raw === undefined) return null;
  const parsed = feedbackSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export type SentencesState = {
  date: IsoDate;
  /** Yapay zekâ özellikleri açık mı (cümle kontrolü butonu) */
  aiEnabled: boolean;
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
 * Bugünün kelimeleri: günün planındaki kelimeler ("çok kolay" denenler hariç).
 * Bugün plan yoksa son 7 günde tanıtılıp çalışılan kelimeler.
 */
async function todaysWordIds(supabase: Db, userId: string, date: IsoDate): Promise<{ ids: number[]; fromRecent: boolean }> {
  const day = await ensureStudyDay(supabase, userId, date);
  const plan = parseTasks(day.tasks).new_words?.plan;
  const planIds = plan ? planWordIds(plan) : [];
  if (planIds.length > 0) {
    // Sınavda ya da günlük testte "Çok kolay" denen kelime (known) plandan çıkmaz; burada ayıklanır (SPEC 5.2b).
    const { data: knownRows, error: knownError } = await supabase
      .from("user_words")
      .select("word_id")
      .eq("lang", "en")
      .eq("user_id", userId)
      .eq("status", "known")
      .in("word_id", planIds);
    if (knownError) fail("Kelime durumları okunamadı", knownError.message);
    const known = new Set(knownRows.map((r) => r.word_id));
    const ids = planIds.filter((id) => !known.has(id));
    if (ids.length > 0) return { ids, fromRecent: false };
  }

  const { data, error } = await supabase
    .from("user_words")
    .select("word_id, introduced_on")
    .eq("lang", "en")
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
    .select("user_word_id, user_words!inner(lang)")
    .eq("user_id", userId)
    .eq("user_words.lang", "en")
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
    .select("id, word_id, text, created_at, ai_feedback, words(lemma)")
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
    feedback: parseFeedback(s.ai_feedback),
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
  return { date, aiEnabled: settings.ai_enabled, min: settings.min_sentences, ...progress, words, sentences, fromRecent };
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
      feedback: null,
    },
    ...progress,
    xpGained,
    dayJustCompleted: before.day.completed_at === null && after.day.completed_at !== null,
  };
}

export type CheckSentencesResult =
  | { ok: true; sentences: SavedSentence[]; checked: number; xpGained: number }
  | { ok: false; reason: AiFailReason };

/** Model çıktısını saklanacak geri bildirime çevirir. Uygunsuz cümle hiçbir zaman doğru sayılmaz. */
export function toFeedback(r: SentenceCheckResult): SentenceFeedback {
  return {
    word_used_correctly: r.word_used_correctly,
    grammar_ok: r.grammar_ok,
    natural: r.natural,
    explanation_tr: r.explanation_tr,
    score: r.score,
    inappropriate: r.inappropriate,
    ok: r.word_used_correctly && r.grammar_ok && !r.inappropriate,
    corrected: r.inappropriate ? "" : r.corrected,
    errors: r.inappropriate ? [] : r.errors,
  };
}

/**
 * Günün kontrol edilmemiş cümlelerini TEK yapay zekâ isteğinde kontrol eder (SPEC 5.7, 7.2).
 * Sonuç sentences.ai_feedback / corrected / ok'a yazılır. Doğru bulunan her cümle +5 XP.
 * Yalnızca hâlâ kontrol edilmemiş satır güncellenir: aynı anda iki istek gelse de XP iki kez verilmez.
 */
export async function checkTodaysSentences(supabase: Db, userId: string, now: Date): Promise<CheckSentencesResult> {
  const date = getStudyDate(now);
  const [settings, all] = await Promise.all([loadSettings(supabase, userId), todaysSentences(supabase, userId, date)]);
  const unchecked = all.filter((s) => s.feedback === null).slice(0, SENTENCE_CHECK_BATCH);
  if (unchecked.length === 0) return { ok: true, sentences: all, checked: 0, xpGained: 0 };

  const wordIds = [...new Set(unchecked.flatMap((s) => (s.wordId === null ? [] : [s.wordId])))];
  const words = new Map((await loadStudyWords(supabase, userId, wordIds)).map((w) => [w.wordId, w]));
  const items: SentenceCheckItem[] = unchecked.map((s, i) => {
    const w = s.wordId === null ? undefined : words.get(s.wordId);
    return { id: String(i + 1), target_word: w?.lemma ?? s.lemma ?? "", meanings: w ? meaningsOf(w) : [], sentence: s.text };
  });

  const res = await runAiTask({
    supabase,
    userId,
    now,
    aiEnabled: settings.ai_enabled,
    feature: "sentence_check",
    schema: sentenceCheckSchema,
    system: sentenceCheckSystem(settings.cefr),
    prompt: sentenceCheckPrompt(items),
    mock: () => mockSentenceCheck(items),
  });
  if (!res.ok) return res;

  const byId = new Map(res.data.sentences.map((r) => [r.id, r]));
  let checked = 0;
  let okCount = 0;
  const errorItems: ErrorLogItem[] = [];
  for (const [i, s] of unchecked.entries()) {
    const r = byId.get(items[i]?.id ?? "");
    if (!r) continue;
    const feedback = toFeedback(r);
    const { data, error } = await supabase
      .from("sentences")
      .update({ ai_feedback: feedback as unknown as Json, corrected: feedback.corrected || null, ok: feedback.ok })
      .eq("id", s.id)
      .eq("user_id", userId)
      .is("ai_feedback", null)
      .select("id");
    if (error) fail("Cümle geri bildirimi kaydedilemedi", error.message);
    if (data.length === 0) continue;
    checked += 1;
    if (feedback.ok) okCount += 1;
    errorItems.push(...toLogItems(feedback.errors, s.text, feedback.corrected || null));
  }
  // Bulunan hatalar hata defterine (SPEC 7.2, 7.4); aynı hata tekrar gelirse görülme sayısı artar.
  await logErrors(supabase, "sentence", errorItems, now);

  const xpGained = sentenceAiBonusXp(okCount);
  if (xpGained > 0) await updateDayTasks(supabase, userId, date, (tasks) => tasks, { xpDelta: xpGained });

  return { ok: true, sentences: await todaysSentences(supabase, userId, date), checked, xpGained };
}
