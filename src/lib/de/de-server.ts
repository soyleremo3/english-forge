import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isPassing } from "@/lib/answer-check";
import { countDeDue } from "@/lib/de/due-server";
import {
  buildExercise,
  buildReview,
  canPractice,
  DE_EXERCISE_KINDS,
  type DeExerciseItem,
  type DeExerciseKind,
  errorCategory,
  gradeExercise,
  promptOf,
  rebuildItem,
  type WeightedWord,
} from "@/lib/de/exercises";
import { filledSentence, findLessonItem, gradeLessonAnswer, lessonById, lessonErrorCategory, lessonPrompt, lessonScore } from "@/lib/de/grammar";
import { dailyAverage, type DayMinutes } from "@/lib/de/plan";
import {
  applyGermanXp,
  DE_GROUP_SIZE,
  DE_PRACTICE_MIN_QUESTIONS,
  type GermanProgress,
  type GermanTaskContext,
  germanTaskDone,
  nextGroup,
  parseGermanProgress,
  tomorrowExtraLoad,
} from "@/lib/de/task";
import { type DeGrade, type DeQuizDirection, type DeStudyWord, gradeDe, toDeStudyWord, withDeAppeal } from "@/lib/de/word";
import { type CardFields, firstReview, nextReview, type ReviewGrade, reviewedToday } from "@/lib/fsrs";
import { estimateMinutes, groupQuizXp, reviewXp, XP } from "@/lib/gamification";
import { logErrors } from "@/lib/error-log-server";
import type { Settings } from "@/lib/settings";
import { capByWeight, seededRng, typedIndexes, WEIGHT_LOOKBACK_DAYS } from "@/lib/study/weighting";
import {
  composeDayWords,
  createPlan,
  isPlanComplete,
  markGroupCompleted,
  type NewWordsPlan,
  planWordIds,
  replaceWordInPlan,
  restoreWordInPlan,
} from "@/lib/study/new-words-plan";
import { tooEasyPatch, undoTooEasyPatch } from "@/lib/study/too-easy";
import { ensureStudyDay, loadSettings, loadToday } from "@/lib/study-days";
import type { Database } from "@/lib/supabase/database.types";
import type { JsonValue } from "@/lib/supabase/json";
import { addDays, endOfStudyDay, getStudyDate, type IsoDate, startOfStudyDay } from "@/lib/time";
import { parseTasks, type StoredTasks } from "@/lib/today/tasks";
import { loadWeights } from "@/lib/word-stats-server";

// Almanca bölümünün sunucu işleri (docs/DE_SPEC.md 5, 6, 9, 11): günün planı, grup sınavı, FSRS tekrarı,
// alıştırmalar, ek çalışma, dakika ve plan verisi. Bütün kelime sorguları lang='de' ile ayrılır.

type Db = SupabaseClient<Database>;

function fail(what: string, message: string): never {
  throw new Error(`${what}: ${message}`);
}

const RATING: Record<ReviewGrade, number> = { again: 1, hard: 2, good: 3, easy: 4 };

/** review_logs.direction: "en" tarafı öğrenilen dil (Almanca) sayılır. */
const LOG_DIRECTION: Record<DeQuizDirection, "tr_en" | "en_tr"> = { tr_de: "tr_en", de_tr: "en_tr" };

// ---------------------------------------------------------------------------
// Kelimeler
// ---------------------------------------------------------------------------

/** Kelimeleri verilen sırayla, kullanıcıya özel kabul listeleriyle yükler (yalnızca Almanca). */
export async function loadDeStudyWords(supabase: Db, userId: string, wordIds: readonly number[]): Promise<DeStudyWord[]> {
  if (wordIds.length === 0) return [];
  const { data, error } = await supabase
    .from("user_words")
    .select("id, word_id, accepted_answers_en, accepted_answers_tr, words!inner(lemma, pos, cefr, example_tr, de, lang)")
    .eq("lang", "de")
    .eq("user_id", userId)
    .in("word_id", [...wordIds]);
  if (error) fail("Almanca kelimeler okunamadı", error.message);
  const byWord = new Map(data.map((r) => [r.word_id, r]));
  return wordIds.flatMap((id) => {
    const r = byWord.get(id);
    if (!r?.words || r.words.lang !== "de") return [];
    const w = toDeStudyWord({
      wordId: id,
      userWordId: r.id,
      lemma: r.words.lemma,
      pos: r.words.pos,
      cefr: r.words.cefr,
      example_tr: r.words.example_tr,
      de: r.words.de,
      accepted_answers_en: r.accepted_answers_en,
      accepted_answers_tr: r.accepted_answers_tr,
    });
    return w ? [w] : [];
  });
}

/** Tanışılmış (learning/review/known) bütün Almanca kelimeler, ağırlıklarıyla (alıştırma havuzu). */
async function loadPracticePool(supabase: Db, userId: string, now: Date): Promise<WeightedWord[]> {
  const { data, error } = await supabase
    .from("user_words")
    .select("id, word_id, lapses, difficulty, stability")
    .eq("lang", "de")
    .eq("user_id", userId)
    .in("status", ["learning", "review", "known"])
    .limit(2000);
  if (error) fail("Almanca kelimeler okunamadı", error.message);
  if (data.length === 0) return [];
  const [words, weights, wrong] = await Promise.all([
    loadDeStudyWords(supabase, userId, data.map((r) => r.word_id)),
    loadWeights(supabase, userId, now, data),
    recentExerciseWrongs(supabase, userId, now),
  ]);
  const weightByWord = new Map(data.map((r) => [r.word_id, weights.get(r.id) ?? 1]));
  // Alıştırmadaki son 14 günün yanlışları da ağırlığı artırır (DE_SPEC 6).
  return words.map((word) => ({
    word,
    weight: (weightByWord.get(word.wordId) ?? 1) + 2 * Math.min(wrong.get(word.wordId) ?? 0, 3),
  }));
}

async function recentExerciseWrongs(supabase: Db, userId: string, now: Date): Promise<Map<number, number>> {
  const since = startOfStudyDay(addDays(getStudyDate(now), -(WEIGHT_LOOKBACK_DAYS - 1))).toISOString();
  const { data, error } = await supabase
    .from("de_answers")
    .select("word_id")
    .eq("user_id", userId)
    .eq("result", "wrong")
    .gte("created_at", since)
    .limit(2000);
  if (error) fail("Almanca alıştırma geçmişi okunamadı", error.message);
  const out = new Map<number, number>();
  for (const r of data) if (r.word_id !== null) out.set(r.word_id, (out.get(r.word_id) ?? 0) + 1);
  return out;
}

// ---------------------------------------------------------------------------
// Günün kaydı (study_days.tasks.german)
// ---------------------------------------------------------------------------

export type GermanDay = {
  date: IsoDate;
  settings: Settings;
  progress: GermanProgress;
  ctx: GermanTaskContext;
};

async function readGermanDay(supabase: Db, userId: string, now: Date): Promise<GermanDay> {
  const date = getStudyDate(now);
  const [settings, day, dueCount] = await Promise.all([
    loadSettings(supabase, userId),
    ensureStudyDay(supabase, userId, date),
    countDeDue(supabase, userId, now),
  ]);
  return {
    date,
    settings,
    progress: parseGermanProgress(parseTasks(day.tasks).german),
    ctx: { dueCount, reviewCap: settings.de_review_cap, dailyNew: settings.de_daily_new },
  };
}

/**
 * Almanca ilerlemesini günceller: güncel gün kaydını okur, `mutate` uygular, XP'yi görev durumuna göre
 * (bitiş +20, ek çalışma sınırı) hesaplar ve dakikayı yeniden tahmin eder. Kazanılan XP'yi döner.
 */
async function writeGerman(
  supabase: Db,
  userId: string,
  now: Date,
  mutate: (p: GermanProgress) => GermanProgress,
  baseXp: number,
): Promise<{ xp: number; progress: GermanProgress }> {
  const date = getStudyDate(now);
  const [day, dueCount, settings, minutes] = await Promise.all([
    ensureStudyDay(supabase, userId, date),
    countDeDue(supabase, userId, now),
    loadSettings(supabase, userId),
    germanDayMinutes(supabase, userId, date),
  ]);
  const tasks: StoredTasks = parseTasks(day.tasks);
  const before = parseGermanProgress(tasks.german);
  const ctx = { dueCount, reviewCap: settings.de_review_cap, dailyNew: settings.de_daily_new };
  const { xp, progress } = applyGermanXp(before, { ...mutate(before), minutes }, baseXp, ctx);
  const { error } = await supabase
    .from("study_days")
    .update({ tasks: { ...tasks, german: progress } as unknown as JsonValue, ...(xp > 0 ? { xp: day.xp + xp } : {}) })
    .eq("user_id", userId)
    .eq("study_date", date);
  if (error) fail("Almanca ilerlemesi kaydedilemedi", error.message);
  return { xp, progress };
}

/** Görev durumu değişmiş olabilir (ör. vadeli kart bitti): yeniden hesaplanıp yazılır, gün kapanabilir. */
export async function syncGermanTask(supabase: Db, userId: string, now: Date): Promise<void> {
  await writeGerman(supabase, userId, now, (p) => p, 0);
  await loadToday(supabase, userId, now);
}

// ---------------------------------------------------------------------------
// Günün planı ve grup çalışması (DE_SPEC 5)
// ---------------------------------------------------------------------------

/**
 * Önce gelecek Almanca kelimeler: dünden kalanlar (status='new', introduced_on < bugün) ve sözlükten öne alınanlar
 * (introduced_on boş, prioritized_at dolu). Sıra: devredenler tanıtılma gününe, öne alınanlar alınma zamanına göre.
 */
async function carryoverDeIds(supabase: Db, userId: string, date: IsoDate, exclude: ReadonlySet<number>): Promise<number[]> {
  const { data, error } = await supabase
    .from("user_words")
    .select("word_id, introduced_on, prioritized_at, words!inner(rank)")
    .eq("lang", "de")
    .eq("user_id", userId)
    .eq("status", "new")
    .or("introduced_on.not.is.null,prioritized_at.not.is.null");
  if (error) fail("Devreden Almanca kelimeler okunamadı", error.message);
  const key = (r: (typeof data)[number]) => r.introduced_on ?? `~${r.prioritized_at ?? ""}`;
  return data
    .filter((r) => !exclude.has(r.word_id))
    .filter((r) => (r.introduced_on !== null ? r.introduced_on < date : r.prioritized_at !== null))
    .sort(
      (a, b) =>
        key(a).localeCompare(key(b)) || (a.words?.rank ?? Number.MAX_SAFE_INTEGER) - (b.words?.rank ?? Number.MAX_SAFE_INTEGER),
    )
    .map((r) => r.word_id);
}

async function freshDeIds(supabase: Db, limit: number): Promise<number[]> {
  if (limit <= 0) return [];
  const { data, error } = await supabase.rpc("next_fresh_words", { p_limit: limit, p_lang: "de" });
  if (error) fail("Almanca kelime kuyruğu okunamadı", error.message);
  return data.map((w) => w.id);
}

async function pickDeWords(supabase: Db, userId: string, date: IsoDate, limit: number, exclude: ReadonlySet<number>) {
  if (limit <= 0) return [];
  const carry = await carryoverDeIds(supabase, userId, date, exclude);
  const fresh = carry.length >= limit ? [] : await freshDeIds(supabase, limit + exclude.size);
  return composeDayWords(carry, fresh.filter((id) => !exclude.has(id)), limit);
}

async function attachDeToDay(supabase: Db, userId: string, date: IsoDate, wordIds: readonly number[]) {
  if (wordIds.length === 0) return;
  const { error: insertError } = await supabase.from("user_words").upsert(
    wordIds.map((word_id) => ({ user_id: userId, word_id, status: "new", introduced_on: date })),
    { onConflict: "user_id,word_id", ignoreDuplicates: true },
  );
  if (insertError) fail("Almanca kelimeler güne eklenemedi", insertError.message);
  const { error } = await supabase
    .from("user_words")
    .update({ introduced_on: date })
    .eq("user_id", userId)
    .eq("lang", "de")
    .eq("status", "new")
    .in("word_id", [...wordIds]);
  if (error) fail("Almanca kelimeler güne bağlanamadı", error.message);
}

/** Günün Almanca planı; yoksa oluşturulur ve sabitlenir (gün içinde değişmez). */
export async function ensureGermanPlan(supabase: Db, userId: string, now: Date): Promise<GermanDay & { plan: NewWordsPlan }> {
  const day = await readGermanDay(supabase, userId, now);
  if (day.progress.plan) return { ...day, plan: day.progress.plan };
  const ids = await pickDeWords(supabase, userId, day.date, day.settings.de_daily_new, new Set());
  await attachDeToDay(supabase, userId, day.date, ids);
  const plan = createPlan(ids, DE_GROUP_SIZE);
  const { progress } = await writeGerman(supabase, userId, now, (p) => (p.plan ? p : { ...p, plan }), 0);
  return { ...day, progress, plan: progress.plan ?? plan };
}

/**
 * "Biraz daha çalış": görev bittiyse ek bir grup (de_extra_new sınırına kadar) ekler. Bitmemiş ek grup varsa
 * yenisi eklenmez, onun sırası döner.
 */
export async function addExtraGroup(supabase: Db, userId: string, now: Date): Promise<{ added: number; groupIndex: number | null }> {
  const day = await ensureGermanPlan(supabase, userId, now);
  if (!germanTaskDone(day.progress, day.ctx)) return { added: 0, groupIndex: null };
  const extra = day.progress.extraPlan ?? { groups: [], completed: [] };
  const open = nextGroup(extra);
  if (open !== null) return { added: 0, groupIndex: open };
  const used = planWordIds(extra).length;
  const room = Math.min(DE_GROUP_SIZE, day.settings.de_extra_new - used);
  if (room <= 0) return { added: 0, groupIndex: null };
  const exclude = new Set([...planWordIds(day.plan), ...planWordIds(extra)]);
  const ids = await pickDeWords(supabase, userId, day.date, room, exclude);
  if (ids.length === 0) return { added: 0, groupIndex: null };
  await attachDeToDay(supabase, userId, day.date, ids);
  await writeGerman(
    supabase,
    userId,
    now,
    (p) => {
      const current = p.extraPlan ?? { groups: [], completed: [] };
      return { ...p, extraPlan: { ...current, groups: [...current.groups, ids] } };
    },
    0,
  );
  return { added: ids.length, groupIndex: extra.groups.length };
}

export type DeSubmittedAnswer = { wordId: number; direction: DeQuizDirection; answer: string; appealed: boolean };

export type DeGroupQuizResult = {
  alreadySaved: boolean;
  xpGained: number;
  correct: number;
  total: number;
  percent: number;
  planDone: boolean;
};

/** İtiraz yalnızca "yanlış" cevapta; artikel hatasında itiraz yok (kural kesin). */
function appealAllowed(grade: DeGrade): boolean {
  return grade.result === "wrong" && grade.warning !== "article_wrong" && grade.warning !== "article_missing";
}

/**
 * Grup sınavını kaydeder (DE_SPEC 5): sunucu cevapları yeniden kontrol eder; her kelime FSRS kartına dönüşür
 * (doğru/neredeyse → Good, yanlış → Again; ilk tekrar ertesi gün). XP: kelime 10, doğru cevap 3.
 */
export async function submitDeGroupQuiz(
  supabase: Db,
  userId: string,
  now: Date,
  input: { groupIndex: number; extra: boolean; answers: readonly DeSubmittedAnswer[] },
): Promise<DeGroupQuizResult> {
  const day = await ensureGermanPlan(supabase, userId, now);
  const plan = input.extra ? day.progress.extraPlan : day.plan;
  const group = plan?.groups[input.groupIndex];
  if (!plan || !group) fail("Grup bulunamadı", String(input.groupIndex));
  if (plan.completed.includes(input.groupIndex)) {
    return { alreadySaved: true, xpGained: 0, correct: 0, total: 0, percent: 0, planDone: isPlanComplete(plan) };
  }

  const ids = input.answers.map((a) => a.wordId);
  if (ids.length !== group.length * 2 && ids.length !== group.length) fail("Sınav cevapları grupla uyuşmuyor", `${ids.length}/${group.length}`);
  if (!ids.every((id) => group.includes(id))) fail("Sınav cevapları grupla uyuşmuyor", "kelime");

  const words = new Map((await loadDeStudyWords(supabase, userId, group)).map((w) => [w.wordId, w]));
  const graded = input.answers.map((a) => {
    const word = words.get(a.wordId);
    if (!word) fail("Kelime bulunamadı", String(a.wordId));
    const answer = a.answer.trim().slice(0, 300);
    const grade = gradeDe(word, a.direction, answer, day.settings.de_require_article);
    const appealed = a.appealed && appealAllowed(grade);
    const final = appealed ? "correct" : grade.result;
    return { ...a, answer, grade, appealed, final };
  });

  // Kelime, sorularının hepsini geçtiyse Good; biri yanlışsa Again.
  for (const wordId of group) {
    const word = words.get(wordId);
    if (!word) continue;
    const mine = graded.filter((g) => g.wordId === wordId);
    const passed = mine.every((g) => isPassing(g.final));
    let updated = word;
    for (const g of mine) if (g.appealed) updated = withDeAppeal(updated, g.direction, g.answer);
    const card = firstReview(now, passed ? "good" : "again", { retention: day.settings.desired_retention });
    const { error } = await supabase
      .from("user_words")
      .update({ ...card, status: "learning", accepted_answers_en: updated.acceptedDe, accepted_answers_tr: updated.acceptedTr })
      .eq("id", word.userWordId)
      .eq("user_id", userId)
      .eq("status", "new");
    if (error) fail("Almanca kart kaydedilemedi", error.message);
    for (const g of mine) {
      const { error: logError } = await supabase.from("review_logs").insert({
        user_id: userId,
        created_at: now.toISOString(),
        user_word_id: word.userWordId,
        kind: "group_quiz",
        rating: passed ? RATING.good : RATING.again,
        direction: LOG_DIRECTION[g.direction],
        answer: g.answer,
        result: g.final,
      });
      if (logError) fail("Almanca tekrar kaydı yazılamadı", logError.message);
    }
  }

  const correct = graded.filter((g) => isPassing(g.final)).length;
  const total = graded.length;
  const percent = total === 0 ? 0 : Math.round((correct / total) * 100);
  const { error: quizError } = await supabase.from("quiz_attempts").insert({
    user_id: userId,
    created_at: now.toISOString(),
    kind: "group",
    lang: "de",
    study_date: day.date,
    score: percent,
    items: graded.map((g) => ({
      word_id: g.wordId,
      direction: g.direction,
      answer: g.answer,
      result: g.grade.result,
      appealed: g.appealed,
      final: g.final,
    })) as unknown as JsonValue,
  });
  if (quizError) fail("Almanca sınav kaydedilemedi", quizError.message);

  const { xp, progress } = await writeGerman(
    supabase,
    userId,
    now,
    (p) => {
      const target = input.extra ? p.extraPlan : p.plan;
      if (!target) return p;
      const marked = markGroupCompleted(target, input.groupIndex);
      return input.extra ? { ...p, extraPlan: marked } : { ...p, plan: marked };
    },
    groupQuizXp(group.length, correct),
  );
  await loadToday(supabase, userId, now);
  const after = input.extra ? progress.extraPlan : progress.plan;
  return { alreadySaved: false, xpGained: xp, correct, total, percent, planDone: after ? isPlanComplete(after) : true };
}

// ---------------------------------------------------------------------------
// Tekrar (FSRS; DE_SPEC 5)
// ---------------------------------------------------------------------------

export type DeReviewQueue = {
  date: IsoDate;
  settings: Settings;
  cards: DeStudyWord[];
  todayCards: DeStudyWord[];
  relearnIds: number[];
  typedIds: number[];
  totalDue: number;
  overflow: number;
  reviewedToday: number;
};

/** Bugünün Almanca tekrar kuyruğu: vadesi gelen kartlar, sınır kadar (sınır aşılınca önce en zorlar). */
export async function loadDeReviewQueue(supabase: Db, userId: string, now: Date): Promise<DeReviewQueue> {
  const day = await readGermanDay(supabase, userId, now);
  const remaining = Math.max(0, day.settings.de_review_cap - day.progress.reviewsDone);
  const { data, error } = await supabase
    .from("user_words")
    .select("id, word_id, due, lapses, difficulty, stability")
    .eq("lang", "de")
    .eq("user_id", userId)
    .in("status", ["learning", "review"])
    .lt("due", endOfStudyDay(day.date).toISOString())
    .order("due", { ascending: true })
    .order("id", { ascending: true });
  if (error) fail("Almanca tekrar kartları okunamadı", error.message);

  const weights = remaining === 0 || data.length === 0 ? new Map<number, number>() : await loadWeights(supabase, userId, now, data);
  const chosen =
    remaining === 0
      ? []
      : capByWeight(
          data.map((r) => ({ id: r.id, wordId: r.word_id, due: r.due ?? "", weight: weights.get(r.id) ?? 1 })),
          remaining,
        );
  const typedAt = typedIndexes(
    chosen.map((c) => c.weight),
    day.settings.typed_review_every,
  );

  const { data: logs, error: logError } = await supabase
    .from("review_logs")
    .select("rating, created_at, user_words!inner(word_id, lang)")
    .eq("user_id", userId)
    .eq("user_words.lang", "de")
    .in("kind", ["review", "typed_review"])
    .gte("created_at", startOfStudyDay(day.date).toISOString())
    .order("created_at", { ascending: true });
  if (logError) fail("Bugünün Almanca tekrarları okunamadı", logError.message);
  const todayIds = [...new Set(logs.map((l) => l.user_words.word_id))];
  const relearnIds = todayIds.filter((id) => logs.find((l) => l.user_words.word_id === id)?.rating === RATING.again);

  const ids = chosen.map((c) => c.wordId);
  const [cards, todayCards] = await Promise.all([
    loadDeStudyWords(supabase, userId, ids),
    loadDeStudyWords(supabase, userId, todayIds),
  ]);
  return {
    date: day.date,
    settings: day.settings,
    cards,
    todayCards,
    relearnIds,
    typedIds: chosen.filter((_, i) => typedAt.has(i)).map((c) => c.wordId),
    totalDue: data.length,
    overflow: Math.max(0, data.length - ids.length),
    reviewedToday: day.progress.reviewsDone,
  };
}

export type DeReviewInput = { wordId: number; grade: ReviewGrade; typed?: { answer: string; appealed: boolean } };
export type DeReviewResult = { alreadyReviewed: boolean; grade: ReviewGrade; result?: "correct" | "almost" | "wrong"; xpGained: number };

/** Kartın o günkü İLK cevabını FSRS'e işler (ek turlar FSRS'i etkilemez). Yazılı soruda not cevaptan çıkar. */
export async function submitDeReview(supabase: Db, userId: string, now: Date, input: DeReviewInput): Promise<DeReviewResult> {
  const date = getStudyDate(now);
  const settings = await loadSettings(supabase, userId);
  const { data: row, error } = await supabase
    .from("user_words")
    .select("id, word_id, status, due, stability, difficulty, elapsed_days, scheduled_days, learning_steps, reps, lapses, state, last_review")
    .eq("lang", "de")
    .eq("user_id", userId)
    .eq("word_id", input.wordId)
    .single();
  if (error) fail("Almanca kart bulunamadı", error.message);
  if (row.status !== "learning" && row.status !== "review") fail("Kart tekrarda değil", row.status);
  if (reviewedToday(row.last_review, now)) return { alreadyReviewed: true, grade: input.grade, xpGained: 0 };
  if (!row.due || new Date(row.due) >= endOfStudyDay(date)) fail("Kartın vadesi gelmedi", String(row.due));

  let grade = input.grade;
  let result: "correct" | "almost" | "wrong" | undefined;
  let acceptedDe: string[] | undefined;
  if (input.typed) {
    const [word] = await loadDeStudyWords(supabase, userId, [input.wordId]);
    if (!word) fail("Kelime bulunamadı", String(input.wordId));
    const g = gradeDe(word, "tr_de", input.typed.answer, settings.de_require_article);
    const appealed = input.typed.appealed && appealAllowed(g);
    result = appealed ? "correct" : g.result;
    grade = isPassing(result) ? "good" : "again";
    if (appealed) acceptedDe = withDeAppeal(word, "tr_de", input.typed.answer).acceptedDe;
  }

  const fields: CardFields = {
    due: row.due,
    stability: row.stability,
    difficulty: row.difficulty,
    elapsed_days: row.elapsed_days,
    scheduled_days: row.scheduled_days,
    learning_steps: row.learning_steps,
    reps: row.reps,
    lapses: row.lapses,
    state: row.state,
    last_review: row.last_review,
  };
  const card = nextReview(fields, now, grade, { retention: settings.desired_retention });
  const { error: updateError } = await supabase
    .from("user_words")
    .update({ ...card, status: card.state === 2 ? "review" : "learning", ...(acceptedDe ? { accepted_answers_en: acceptedDe } : {}) })
    .eq("id", row.id)
    .eq("user_id", userId);
  if (updateError) fail("Almanca kart güncellenemedi", updateError.message);

  const { error: logError } = await supabase.from("review_logs").insert({
    user_id: userId,
    created_at: now.toISOString(),
    user_word_id: row.id,
    kind: input.typed ? "typed_review" : "review",
    rating: RATING[grade],
    direction: "tr_en",
    answer: input.typed ? input.typed.answer.trim().slice(0, 500) : null,
    result: result ?? null,
  });
  if (logError) fail("Almanca tekrar kaydı yazılamadı", logError.message);

  const { xp } = await writeGerman(supabase, userId, now, (p) => ({ ...p, reviewsDone: p.reviewsDone + 1 }), reviewXp(result !== undefined && isPassing(result)));
  return { alreadyReviewed: false, grade, result, xpGained: xp };
}

// ---------------------------------------------------------------------------
// Alıştırmalar ve ek tekrar (DE_SPEC 6, 9)
// ---------------------------------------------------------------------------

export type DePracticeKind = DeExerciseKind | "review";

export type DeExerciseStart =
  | { ok: true; attemptId: number; items: DeExerciseItem[] }
  | { ok: false; reason: "not_enough_words" };

/** Alıştırma oturumu başlatır: de_attempts satırı + 10 soru (ağırlıklı). Ek tekrar yalnızca görev bittikten sonra. */
export async function startDeExercise(supabase: Db, userId: string, now: Date, kind: DePracticeKind): Promise<DeExerciseStart> {
  const day = await readGermanDay(supabase, userId, now);
  const pool = await loadPracticePool(supabase, userId, now);
  const { count, error: countError } = await supabase
    .from("de_attempts")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("study_date", day.date);
  if (countError) fail("Almanca alıştırmaları sayılamadı", countError.message);
  const rng = seededRng(`${userId}:${day.date}:${kind}:${count ?? 0}`);
  const items =
    kind === "review" ? buildReview(pool, rng, day.settings.de_require_article) : buildExercise(kind, pool, rng);
  if (items.length < (kind === "review" ? 1 : DE_PRACTICE_MIN_QUESTIONS)) return { ok: false, reason: "not_enough_words" };

  const extra = kind === "review" || germanTaskDone(day.progress, day.ctx);
  const { data, error } = await supabase
    .from("de_attempts")
    .insert({
      user_id: userId,
      kind: kind === "conjugation" ? "conjugation" : kind,
      study_date: day.date,
      total: items.length,
      extra,
      started_at: now.toISOString(),
    })
    .select("id")
    .single();
  if (error) fail("Almanca alıştırma başlatılamadı", error.message);
  return { ok: true, attemptId: data.id, items };
}

/** Hangi alıştırmalar açılabilir (yeterli kelime var mı). */
export async function practiceAvailability(supabase: Db, userId: string, now: Date): Promise<Record<DeExerciseKind, boolean>> {
  const pool = await loadPracticePool(supabase, userId, now);
  const words = pool.map((p) => p.word);
  return Object.fromEntries(DE_EXERCISE_KINDS.map((k) => [k, canPractice(k, words)])) as Record<DeExerciseKind, boolean>;
}

export type DeExerciseAnswer = { itemId: string; answer: string };
export type DeExerciseResult = {
  alreadySaved: boolean;
  correct: number;
  total: number;
  xpGained: number;
  results: { itemId: string; result: "correct" | "almost" | "wrong"; expected: string; warning?: string }[];
};

/**
 * Alıştırmayı kaydeder: sorular kimliğinden yeniden kurulur, cevaplar sunucuda kontrol edilir; de_answers yazılır,
 * yanlışlar hata defterine ("german") gider. 10+ soruluk ilk alıştırma görevin alıştırma ölçütünü sağlar.
 * XP: doğru cevap başına 3 (ek tekrar dahil; görev bittiyse günlük ek sınırına kadar).
 */
export async function submitDeExercise(
  supabase: Db,
  userId: string,
  now: Date,
  attemptId: number,
  answers: readonly DeExerciseAnswer[],
): Promise<DeExerciseResult> {
  const { data: attempt, error } = await supabase
    .from("de_attempts")
    .select("id, kind, total, finished_at, study_date")
    .eq("id", attemptId)
    .eq("user_id", userId)
    .single();
  if (error) fail("Almanca alıştırma bulunamadı", error.message);
  if (attempt.finished_at) return { alreadySaved: true, correct: 0, total: 0, xpGained: 0, results: [] };
  if (answers.length !== attempt.total || new Set(answers.map((a) => a.itemId)).size !== answers.length) {
    fail("Alıştırma cevapları uyuşmuyor", `${answers.length}/${attempt.total}`);
  }

  const settings = await loadSettings(supabase, userId);
  const wordIds = [...new Set(answers.map((a) => Number(a.itemId.split(":")[1])).filter((n) => Number.isInteger(n) && n > 0))];
  const words = new Map((await loadDeStudyWords(supabase, userId, wordIds)).map((w) => [w.wordId, w]));

  const graded = answers.map((a) => {
    const word = words.get(Number(a.itemId.split(":")[1]));
    const item = word ? rebuildItem(a.itemId, word, settings.de_require_article) : null;
    if (!word || !item) fail("Alıştırma sorusu geçersiz", a.itemId);
    if (attempt.kind === "review" ? item.type !== "review" : item.type === "review") fail("Alıştırma türü uyuşmuyor", a.itemId);
    const answer = a.answer.trim().slice(0, 300);
    return { item, answer, grade: gradeExercise(item, answer) };
  });

  const { error: answersError } = await supabase.from("de_answers").insert(
    graded.map((g) => ({
      user_id: userId,
      attempt_id: attemptId,
      kind: g.item.type,
      word_id: g.item.wordId,
      item_id: g.item.id,
      prompt: promptOf(g.item).slice(0, 300),
      answer: g.answer.replace("|", " "),
      expected: g.grade.expected.slice(0, 300),
      result: g.grade.result,
      created_at: now.toISOString(),
    })),
  );
  if (answersError) fail("Almanca cevaplar kaydedilemedi", answersError.message);

  const correct = graded.filter((g) => isPassing(g.grade.result)).length;
  const { error: finishError } = await supabase
    .from("de_attempts")
    .update({ correct, finished_at: now.toISOString() })
    .eq("id", attemptId)
    .eq("user_id", userId);
  if (finishError) fail("Almanca alıştırma bitirilemedi", finishError.message);

  const wrong = graded.filter((g) => g.grade.result === "wrong" && g.answer.length > 0);
  await logErrors(
    supabase,
    "german",
    wrong.map((g) => ({
      original: g.answer.replace("|", " "),
      corrected: g.grade.expected,
      category: errorCategory(g.item, g.grade),
      rule_tr: ruleText(g.item),
      example: promptOf(g.item),
      example_corrected: null,
    })),
    now,
  );

  const practiced = attempt.kind !== "review" && attempt.total >= DE_PRACTICE_MIN_QUESTIONS;
  const { xp } = await writeGerman(supabase, userId, now, (p) => ({ ...p, practiced: p.practiced || practiced }), correct * XP.correctAnswer);
  await loadToday(supabase, userId, now);
  return {
    alreadySaved: false,
    correct,
    total: graded.length,
    xpGained: xp,
    results: graded.map((g) => ({
      itemId: g.item.id,
      result: g.grade.result,
      expected: g.grade.expected,
      ...(g.grade.warning ? { warning: g.grade.warning } : {}),
    })),
  };
}

/** Hata defteri kuralı (kısa Türkçe; özgün). */
function ruleText(item: DeExerciseItem): string {
  if (item.type === "article") return `${item.lemma}: artikeli ezberle (${item.answers.join(" / ")}).`;
  if (item.type === "plural") return `${item.lemma} kelimesinin çoğulu: die ${item.answers[0] ?? ""}.`;
  if (item.type === "present") return `${item.infinitive}, ${item.person} ile Präsens: ${item.answers[0] ?? ""}.`;
  if (item.type === "perfect") return `${item.infinitive} Perfekt'te ${item.aux.join(" / ")} ile: ${item.answers[0] ?? ""}.`;
  return `"${item.meaning}" Almancada: ${item.articles[0] ? `${item.articles[0]} ` : ""}${item.lemma}.`;
}

// ---------------------------------------------------------------------------
// Dakika ve plan (DE_SPEC 11)
// ---------------------------------------------------------------------------

/** Günün Almanca dakikası: Almanca review_logs + de_answers zamanlarından (5 dk'dan uzun boşluk sayılmaz). */
export async function germanDayMinutes(supabase: Db, userId: string, date: IsoDate): Promise<number> {
  const from = startOfStudyDay(date).toISOString();
  const to = endOfStudyDay(date).toISOString();
  const [logs, answers] = await Promise.all([
    supabase
      .from("review_logs")
      .select("created_at, user_words!inner(lang)")
      .eq("user_id", userId)
      .eq("user_words.lang", "de")
      .gte("created_at", from)
      .lt("created_at", to)
      .limit(5000),
    supabase.from("de_answers").select("created_at").eq("user_id", userId).gte("created_at", from).lt("created_at", to).limit(5000),
  ]);
  if (logs.error) fail("Almanca cevap kayıtları okunamadı", logs.error.message);
  if (answers.error) fail("Almanca alıştırma cevapları okunamadı", answers.error.message);
  const stamps = [...logs.data.map((l) => l.created_at), ...answers.data.map((a) => a.created_at)].sort();
  return estimateMinutes(stamps);
}

/** Bütün günlerin Almanca dakikaları (study_days.tasks.german.minutes). */
export async function loadGermanMinuteHistory(supabase: Db, userId: string): Promise<DayMinutes[]> {
  const { data, error } = await supabase
    .from("study_days")
    .select("study_date, tasks")
    .eq("user_id", userId)
    .order("study_date", { ascending: false })
    .limit(1500);
  if (error) fail("Almanca dakika geçmişi okunamadı", error.message);
  return data.map((d) => ({ date: d.study_date, minutes: parseGermanProgress(parseTasks(d.tasks).german).minutes }));
}

/** Son 14 günün Almanca "Bilemedim" oranı (yarın yükü notu). */
async function againRate(supabase: Db, userId: string, now: Date): Promise<number> {
  const since = startOfStudyDay(addDays(getStudyDate(now), -13)).toISOString();
  const { data, error } = await supabase
    .from("review_logs")
    .select("rating, user_words!inner(lang)")
    .eq("user_id", userId)
    .eq("user_words.lang", "de")
    .in("kind", ["review", "typed_review", "group_quiz"])
    .gte("created_at", since)
    .limit(5000);
  if (error) fail("Almanca tekrar geçmişi okunamadı", error.message);
  const rated = data.filter((r) => r.rating !== null);
  return rated.length === 0 ? 0 : rated.filter((r) => r.rating === RATING.again).length / rated.length;
}

/** Yarın vadesi gelecek Almanca kart (yarın yükü notu). */
async function countDueTomorrow(supabase: Db, userId: string, date: IsoDate): Promise<number> {
  const { count, error } = await supabase
    .from("user_words")
    .select("id", { count: "exact", head: true })
    .eq("lang", "de")
    .eq("user_id", userId)
    .in("status", ["learning", "review"])
    .lt("due", endOfStudyDay(addDays(date, 1)).toISOString());
  if (error) fail("Yarının Almanca kartları sayılamadı", error.message);
  return count ?? 0;
}

export type GermanHome = {
  date: IsoDate;
  settings: Settings;
  progress: GermanProgress;
  ctx: GermanTaskContext;
  done: boolean;
  nextGroupIndex: number | null;
  planSize: number;
  learned: { learning: number; review: number; known: number; bank: number };
  practice: Record<DeExerciseKind, boolean>;
  minutes: { today: number; total: number; average: ReturnType<typeof dailyAverage> };
  extra: {
    nextGroupIndex: number | null;
    remainingNew: number;
    tomorrowDue: number;
    load: { min: number; max: number };
  };
};

/** /german ana ekranının verisi. */
export async function loadGermanHome(supabase: Db, userId: string, now: Date): Promise<GermanHome> {
  const day = await ensureGermanPlan(supabase, userId, now);
  const [statusRows, bank, practice, history, rate, tomorrowDue] = await Promise.all([
    supabase.from("user_words").select("status").eq("lang", "de").eq("user_id", userId).in("status", ["learning", "review", "known"]).limit(5000),
    supabase.from("words").select("id", { count: "exact", head: true }).eq("lang", "de"),
    practiceAvailability(supabase, userId, now),
    loadGermanMinuteHistory(supabase, userId),
    againRate(supabase, userId, now),
    countDueTomorrow(supabase, userId, day.date),
  ]);
  if (statusRows.error) fail("Almanca kelime durumları okunamadı", statusRows.error.message);
  if (bank.error) fail("Almanca banka sayılamadı", bank.error.message);
  const count = (s: string) => statusRows.data.filter((r) => r.status === s).length;
  const extraPlan = day.progress.extraPlan;
  const usedExtra = extraPlan ? planWordIds(extraPlan).length : 0;
  const remainingNew = Math.max(0, day.settings.de_extra_new - usedExtra);
  const today = history.find((h) => h.date === day.date)?.minutes ?? day.progress.minutes;
  return {
    date: day.date,
    settings: day.settings,
    progress: day.progress,
    ctx: day.ctx,
    done: germanTaskDone(day.progress, day.ctx),
    nextGroupIndex: nextGroup(day.plan),
    planSize: planWordIds(day.plan).length,
    learned: { learning: count("learning"), review: count("review"), known: count("known"), bank: bank.count ?? 0 },
    practice,
    minutes: {
      today,
      total: history.reduce((sum, h) => sum + h.minutes, 0),
      average: dailyAverage(history, day.date),
    },
    extra: {
      nextGroupIndex: nextGroup(extraPlan),
      remainingNew,
      tomorrowDue,
      load: tomorrowExtraLoad(Math.min(remainingNew, DE_GROUP_SIZE), rate),
    },
  };
}

/** Grup çalışma sayfası verisi: ana ya da ek plandaki grup. */
export async function loadDeGroup(
  supabase: Db,
  userId: string,
  now: Date,
  groupIndex: number,
  extra: boolean,
): Promise<{ date: IsoDate; settings: Settings; words: DeStudyWord[]; groupCount: number; completed: boolean } | null> {
  const day = await ensureGermanPlan(supabase, userId, now);
  const plan = extra ? day.progress.extraPlan : day.plan;
  const group = plan?.groups[groupIndex];
  if (!plan || !group) return null;
  return {
    date: day.date,
    settings: day.settings,
    words: await loadDeStudyWords(supabase, userId, group),
    groupCount: plan.groups.length,
    completed: plan.completed.includes(groupIndex),
  };
}

// ---------------------------------------------------------------------------
// "Çok kolay" (DE_SPEC 5: İngilizceyle aynı kural)
// ---------------------------------------------------------------------------

async function loadDeRow(supabase: Db, userId: string, wordId: number) {
  const { data, error } = await supabase
    .from("user_words")
    .select("id, status, status_before_known")
    .eq("lang", "de")
    .eq("user_id", userId)
    .eq("word_id", wordId)
    .maybeSingle();
  if (error) fail("Almanca kelime okunamadı", error.message);
  return data;
}

/** Plandaki kelime known olur, kuyruktaki sıradaki Almanca kelime aynı gruba gelir. Sınavı bitmiş grupta yok. */
export async function markDeWordKnown(
  supabase: Db,
  userId: string,
  now: Date,
  wordId: number,
  extra: boolean,
): Promise<{ replacement: DeStudyWord | null; groupIndex: number }> {
  const day = await ensureGermanPlan(supabase, userId, now);
  const plan = extra ? day.progress.extraPlan : day.plan;
  const groupIndex = plan ? plan.groups.findIndex((g) => g.includes(wordId)) : -1;
  if (!plan || groupIndex === -1) fail("Kelime bugünün Almanca planında yok", String(wordId));
  if (plan.completed.includes(groupIndex)) fail("Grubun sınavı zaten yapıldı", String(groupIndex));

  const row = await loadDeRow(supabase, userId, wordId);
  const patch = row ? tooEasyPatch(row, now, "too_easy") : null;
  if (row && patch) {
    const { error } = await supabase.from("user_words").update(patch).eq("id", row.id).eq("user_id", userId);
    if (error) fail("Kelime 'çok kolay' olarak işaretlenemedi", error.message);
  }

  const exclude = new Set([...planWordIds(day.plan), ...(day.progress.extraPlan ? planWordIds(day.progress.extraPlan) : [])]);
  const [nextId] = await pickDeWords(supabase, userId, day.date, 1, exclude);
  if (nextId !== undefined) await attachDeToDay(supabase, userId, day.date, [nextId]);
  await writeGerman(
    supabase,
    userId,
    now,
    (p) => {
      const target = extra ? p.extraPlan : p.plan;
      if (!target) return p;
      const replaced = replaceWordInPlan(target, wordId, nextId ?? null);
      return extra ? { ...p, extraPlan: replaced } : { ...p, plan: replaced };
    },
    0,
  );
  if (nextId === undefined) return { replacement: null, groupIndex };
  const [replacement] = await loadDeStudyWords(supabase, userId, [nextId]);
  return { replacement: replacement ?? null, groupIndex };
}

/** "Geri al": kelime önceki durumuna ve aynı gruba döner; yerine gelen kelime gruptan çıkar. */
export async function undoDeWordKnown(
  supabase: Db,
  userId: string,
  now: Date,
  input: { wordId: number; replacementId: number | null; groupIndex: number; extra: boolean },
): Promise<{ restored: DeStudyWord | null }> {
  const day = await ensureGermanPlan(supabase, userId, now);
  const row = await loadDeRow(supabase, userId, input.wordId);
  const patch = row ? undoTooEasyPatch(row) : null;
  if (row && patch) {
    const { error } = await supabase.from("user_words").update(patch).eq("id", row.id).eq("user_id", userId).eq("status", "known");
    if (error) fail("'Çok kolay' geri alınamadı", error.message);
  }
  const plan = input.extra ? day.progress.extraPlan : day.plan;
  if (!plan || plan.completed.includes(input.groupIndex) || !plan.groups[input.groupIndex]) return { restored: null };
  const restoredPlan = restoreWordInPlan(plan, input.groupIndex, input.wordId, input.replacementId);
  if (restoredPlan === plan) return { restored: null };
  if (input.replacementId !== null && plan.groups[input.groupIndex]?.includes(input.replacementId)) {
    const { error } = await supabase
      .from("user_words")
      .update({ introduced_on: null })
      .eq("user_id", userId)
      .eq("lang", "de")
      .eq("word_id", input.replacementId)
      .eq("status", "new");
    if (error) fail("Yerine gelen kelime ayrılamadı", error.message);
  }
  await attachDeToDay(supabase, userId, day.date, [input.wordId]);
  await writeGerman(supabase, userId, now, (p) => (input.extra ? { ...p, extraPlan: restoredPlan } : { ...p, plan: restoredPlan }), 0);
  const [restored] = await loadDeStudyWords(supabase, userId, [input.wordId]);
  return { restored: restored ?? null };
}

/** Kelimeler sayfasının Almanca listesi için artikel ve çoğul (words.de). */
export async function loadDeGrammarByIds(
  supabase: Db,
  ids: readonly number[],
): Promise<Map<number, Pick<DeStudyWord, "pos" | "genders" | "pluralOnly" | "pluralNone" | "plural" | "lemma">>> {
  if (ids.length === 0) return new Map();
  const { data, error } = await supabase.from("words").select("id, lemma, pos, de").eq("lang", "de").in("id", [...ids]);
  if (error) fail("Almanca kelime bilgisi okunamadı", error.message);
  const out = new Map<number, Pick<DeStudyWord, "pos" | "genders" | "pluralOnly" | "pluralNone" | "plural" | "lemma">>();
  for (const r of data) {
    const w = toDeStudyWord({
      wordId: r.id,
      userWordId: 0,
      lemma: r.lemma,
      pos: r.pos,
      cefr: null,
      example_tr: null,
      de: r.de,
      accepted_answers_en: null,
      accepted_answers_tr: null,
    });
    if (w) out.set(r.id, { pos: w.pos, genders: w.genders, pluralOnly: w.pluralOnly, pluralNone: w.pluralNone, plural: w.plural, lemma: w.lemma });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Dilbilgisi mini dersleri (DE_SPEC 15)
// ---------------------------------------------------------------------------

export type DeLessonProgress = { bestScore: number; completed: boolean };

/** Derslerin ilerlemesi (de_lesson_progress). */
export async function loadLessonProgress(supabase: Db, userId: string): Promise<Map<string, DeLessonProgress>> {
  const { data, error } = await supabase.from("de_lesson_progress").select("lesson_id, best_score, completed_at").eq("user_id", userId);
  if (error) fail("Ders ilerlemesi okunamadı", error.message);
  return new Map(data.map((r) => [r.lesson_id, { bestScore: r.best_score, completed: r.completed_at !== null }]));
}

/** Ders alıştırması başlatır (de_attempts, kind 'grammar'). Görev bittiyse ek çalışma sayılır. */
export async function startDeLesson(supabase: Db, userId: string, now: Date, lessonId: string): Promise<{ attemptId: number } | null> {
  const lesson = lessonById(lessonId);
  if (!lesson) return null;
  const day = await readGermanDay(supabase, userId, now);
  const { data, error } = await supabase
    .from("de_attempts")
    .insert({
      user_id: userId,
      kind: "grammar",
      lesson_id: lesson.id,
      study_date: day.date,
      total: lesson.exercises.length,
      extra: germanTaskDone(day.progress, day.ctx),
      started_at: now.toISOString(),
    })
    .select("id")
    .single();
  if (error) fail("Ders alıştırması başlatılamadı", error.message);
  return { attemptId: data.id };
}

export type DeLessonResult = DeExerciseResult & { score: number; bestScore: number };

/**
 * Ders alıştırmasını kaydeder: cevaplar sunucuda data/de/grammar.json'dan yeniden kontrol edilir; de_answers yazılır,
 * yanlışlar hata defterine ("german") gider, de_lesson_progress en iyi puanı tutar. Bitmiş ders alıştırması görevin
 * "1 alıştırma" ölçütünü sağlar (DE_SPEC 15). XP: doğru cevap başına 3.
 */
export async function submitDeLesson(
  supabase: Db,
  userId: string,
  now: Date,
  attemptId: number,
  answers: readonly DeExerciseAnswer[],
): Promise<DeLessonResult> {
  const { data: attempt, error } = await supabase
    .from("de_attempts")
    .select("id, kind, lesson_id, total, finished_at")
    .eq("id", attemptId)
    .eq("user_id", userId)
    .single();
  if (error) fail("Ders alıştırması bulunamadı", error.message);
  const lesson = attempt.kind === "grammar" && attempt.lesson_id ? lessonById(attempt.lesson_id) : undefined;
  if (!lesson) fail("Ders alıştırması geçersiz", String(attemptId));
  if (attempt.finished_at) return { alreadySaved: true, correct: 0, total: 0, xpGained: 0, results: [], score: 0, bestScore: 0 };
  if (answers.length !== attempt.total || new Set(answers.map((a) => a.itemId)).size !== answers.length) {
    fail("Ders cevapları uyuşmuyor", `${answers.length}/${attempt.total}`);
  }

  const graded = answers.map((a) => {
    const found = findLessonItem(a.itemId);
    if (!found || found.lesson.id !== lesson.id) fail("Ders sorusu geçersiz", a.itemId);
    const answer = a.answer.trim().slice(0, 300);
    return { ex: found.exercise, itemId: a.itemId, answer, grade: gradeLessonAnswer(found.exercise, answer) };
  });

  const { error: answersError } = await supabase.from("de_answers").insert(
    graded.map((g) => ({
      user_id: userId,
      attempt_id: attemptId,
      kind: "grammar",
      word_id: null,
      item_id: g.itemId,
      prompt: lessonPrompt(g.ex).slice(0, 300),
      answer: g.answer,
      expected: g.grade.expected.slice(0, 300),
      result: g.grade.result,
      created_at: now.toISOString(),
    })),
  );
  if (answersError) fail("Ders cevapları kaydedilemedi", answersError.message);

  const correct = graded.filter((g) => isPassing(g.grade.result)).length;
  const { error: finishError } = await supabase
    .from("de_attempts")
    .update({ correct, finished_at: now.toISOString() })
    .eq("id", attemptId)
    .eq("user_id", userId);
  if (finishError) fail("Ders alıştırması bitirilemedi", finishError.message);

  const score = lessonScore(correct, graded.length);
  const { data: prev, error: prevError } = await supabase
    .from("de_lesson_progress")
    .select("best_score, completed_at")
    .eq("user_id", userId)
    .eq("lesson_id", lesson.id)
    .maybeSingle();
  if (prevError) fail("Ders ilerlemesi okunamadı", prevError.message);
  const bestScore = Math.max(prev?.best_score ?? 0, score);
  const { error: progressError } = await supabase.from("de_lesson_progress").upsert(
    { user_id: userId, lesson_id: lesson.id, best_score: bestScore, completed_at: prev?.completed_at ?? now.toISOString(), updated_at: now.toISOString() },
    { onConflict: "user_id,lesson_id" },
  );
  if (progressError) fail("Ders ilerlemesi kaydedilemedi", progressError.message);

  const wrong = graded.filter((g) => g.grade.result === "wrong" && g.answer.length > 0);
  await logErrors(
    supabase,
    "german",
    wrong.map((g) => ({
      original: g.ex.q ? g.ex.q.replace("___", g.answer) : g.answer,
      corrected: filledSentence(g.ex),
      category: lessonErrorCategory(lesson, g.ex),
      rule_tr: `${lesson.title}: ${g.ex.why}`,
      example: lessonPrompt(g.ex),
      example_corrected: null,
    })),
    now,
  );

  const { xp } = await writeGerman(supabase, userId, now, (p) => ({ ...p, practiced: true }), correct * XP.correctAnswer);
  await loadToday(supabase, userId, now);
  return {
    alreadySaved: false,
    correct,
    total: graded.length,
    xpGained: xp,
    score,
    bestScore,
    results: graded.map((g) => ({
      itemId: g.itemId,
      result: g.grade.result,
      expected: g.grade.expected,
      ...(g.grade.warning ? { warning: g.grade.warning } : {}),
    })),
  };
}
