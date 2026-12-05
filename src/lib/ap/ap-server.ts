import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { type ApCard, type ApMcq, type ApSubject, loadApContent } from "@/lib/ap/content";
import { buildPlan, currentWeek, type PlanWeek, showRegistration } from "@/lib/ap/plan";
import {
  AP_TASK_MIN_QUESTIONS,
  type AnswerRow,
  filterQuestions,
  historyByQuestion,
  MISTAKES_MAX,
  type Mistake,
  mistakes,
  PRACTICE_LENGTHS,
  pickPractice,
  unitProgress,
} from "@/lib/ap/selection";
import { type CardFields, firstReview, nextReview, reviewedToday } from "@/lib/fsrs";
import { XP } from "@/lib/gamification";
import type { Settings } from "@/lib/settings";
import { countApDue } from "@/lib/ap/due-server";
import { loadSettings, saveSettings, updateDayTasks } from "@/lib/study-days";
import type { Database } from "@/lib/supabase/database.types";
import { endOfStudyDay, getStudyDate, startOfStudyDay } from "@/lib/time";
import { apTaskDone, type StoredTasks } from "@/lib/today/tasks";

// AP bölümünün veritabanı işleri (docs/AP_SPEC.md 4–8, 10). İçerik repodaki doğrulanmış data dosyalarından gelir.

type Db = SupabaseClient<Database>;
const SUBJECT: ApSubject = "ap_csa";
const PAGE = 1000;

function fail(what: string, detail: string): never {
  throw new Error(`${what}: ${detail}`);
}

// --- Okuma yardımcıları -----------------------------------------------------------------------------------------

/** Kullanıcının bütün AP ilk cevapları (sayfalı). */
export async function loadAnswerRows(supabase: Db, userId: string): Promise<AnswerRow[]> {
  const rows: AnswerRow[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("ap_answers")
      .select("question_id, unit, correct, created_at")
      .eq("user_id", userId)
      .eq("subject", SUBJECT)
      .order("created_at", { ascending: false })
      .range(from, from + PAGE - 1);
    if (error) fail("AP cevapları okunamadı", error.message);
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}

type CardStateRow = Database["public"]["Tables"]["ap_card_states"]["Row"];

async function loadCardStates(supabase: Db, userId: string): Promise<CardStateRow[]> {
  const rows: CardStateRow[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("ap_card_states")
      .select("*")
      .eq("user_id", userId)
      .eq("subject", SUBJECT)
      .range(from, from + PAGE - 1);
    if (error) fail("AP kartları okunamadı", error.message);
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}

// --- Bugün görevi ------------------------------------------------------------------------------------------------

/**
 * AP görevini günceller (AP_SPEC 8): count/practiced değişir, tamamlanınca görev bitişi XP'si bir kez verilir.
 * Günün tamamlanması (zorunluysa) Bugün ekranının loadToday'iyle olur.
 */
async function updateApTask(
  supabase: Db,
  userId: string,
  now: Date,
  patch: { countDelta?: number; practiced?: boolean; xp?: number },
): Promise<void> {
  const date = getStudyDate(now);
  const due = await countApDue(supabase, userId, now);
  let finishXp = 0;
  await updateDayTasks(
    supabase,
    userId,
    date,
    (tasks: StoredTasks) => {
      const cur = tasks.ap ?? { done: false, count: 0, practiced: false };
      const next = {
        done: cur.done,
        count: cur.count + (patch.countDelta ?? 0),
        practiced: cur.practiced || patch.practiced === true,
      };
      if (!cur.done && apTaskDone({ done: false, practiced: next.practiced }, due)) {
        next.done = true;
        finishXp = XP.apTaskFinish;
      }
      return { ...tasks, ap: next };
    },
    // mutate'ten sonra okunur: görev bu güncellemeyle bittiyse bitiş XP'si de eklenir.
    { xpDelta: () => (patch.xp ?? 0) + finishXp },
  );
}

// --- Kavram kartları ---------------------------------------------------------------------------------------------

export type CardQueueItem = { card: ApCard; isNew: boolean };

/**
 * Bugünün kart kuyruğu (AP_SPEC 4): vadesi gelen kartlar (ap_review_cap'e kadar) ve günlük yeni kart hakkı
 * (ap_daily_new). Yeni kartlar önce bu haftanın ünitesinden gelir.
 */
export async function loadCardQueue(
  supabase: Db,
  userId: string,
  now: Date,
): Promise<{ queue: CardQueueItem[]; reviewedToday: number; settings: Settings }> {
  const [settings, states] = await Promise.all([loadSettings(supabase, userId), loadCardStates(supabase, userId)]);
  const { course, cards } = loadApContent();
  const date = getStudyDate(now);
  const end = endOfStudyDay(date).getTime();
  const start = startOfStudyDay(date).getTime();
  const byId = new Map(cards.map((c) => [c.id, c]));

  const reviewedTodayCount = states.filter((s) => s.last_review && new Date(s.last_review).getTime() >= start).length;
  const introducedToday = states.filter((s) => s.introduced_on === date).length;

  const due = states
    .filter((s) => new Date(s.due).getTime() < end && byId.has(s.card_id))
    .sort((a, b) => a.due.localeCompare(b.due))
    .slice(0, Math.max(0, settings.ap_review_cap - reviewedTodayCount))
    .map((s) => ({ card: byId.get(s.card_id) as ApCard, isNew: false }));

  const known = new Set(states.map((s) => s.card_id));
  const week = currentWeek(buildPlan(date, course.exam.date, course.plan_weights), date);
  const focus = week?.unit ?? null;
  const fresh = cards
    .filter((c) => !known.has(c.id))
    .sort((a, b) => Number(b.unit === focus) - Number(a.unit === focus) || a.unit - b.unit)
    .slice(0, Math.max(0, settings.ap_daily_new - introducedToday))
    .map((card) => ({ card, isNew: true }));

  return { queue: [...due, ...fresh], reviewedToday: reviewedTodayCount, settings };
}

export const cardAnswerSchema = z.object({ cardId: z.string().max(40), known: z.boolean() });

/**
 * Kart cevabı (AP_SPEC 4): "Bilemedim" = again, "Bildim" = good. Aynı gün ikinci cevap FSRS'i değiştirmez.
 * Günde ilk kez cevaplanan kart XP.apCard verir.
 */
export async function submitCardAnswer(
  supabase: Db,
  userId: string,
  now: Date,
  input: z.infer<typeof cardAnswerSchema>,
): Promise<{ counted: boolean }> {
  const { cards } = loadApContent();
  if (!cards.some((c) => c.id === input.cardId)) return { counted: false };
  const settings = await loadSettings(supabase, userId);
  const { data: row, error } = await supabase
    .from("ap_card_states")
    .select("*")
    .eq("user_id", userId)
    .eq("subject", SUBJECT)
    .eq("card_id", input.cardId)
    .maybeSingle();
  if (error) fail("AP kartı okunamadı", error.message);
  if (row && reviewedToday(row.last_review, now)) return { counted: false };

  const grade = input.known ? "good" : "again";
  const options = { retention: settings.desired_retention };
  const fields: CardFields = row ? nextReview(row, now, grade, options) : firstReview(now, grade, options);
  const values = { ...fields, last_review: now.toISOString() };
  if (row) {
    const { error: upErr } = await supabase.from("ap_card_states").update(values).eq("id", row.id);
    if (upErr) fail("AP kartı kaydedilemedi", upErr.message);
  } else {
    const { error: insErr } = await supabase.from("ap_card_states").insert({
      ...values,
      user_id: userId,
      subject: SUBJECT,
      card_id: input.cardId,
      introduced_on: getStudyDate(now),
      created_at: now.toISOString(),
    });
    // Aynı anda iki istek: tekil kısıt ikinciyi reddeder, sayılmaz.
    if (insErr) return { counted: false };
  }
  await updateApTask(supabase, userId, now, { xp: XP.apCard });
  return { counted: true };
}

// --- Pratik oturumu -----------------------------------------------------------------------------------------------

export const startPracticeSchema = z.object({
  mode: z.enum(["practice", "mistakes"]),
  unit: z.number().int().min(1).max(4).nullable(),
  topic: z.string().max(10).nullable(),
  length: z.number().int().refine((n) => (PRACTICE_LENGTHS as readonly number[]).includes(n)),
});

export type StartedPractice = { attemptId: number; questionIds: string[] };

export async function startPractice(
  supabase: Db,
  userId: string,
  now: Date,
  input: z.infer<typeof startPracticeSchema>,
): Promise<StartedPractice | null> {
  const { mcqs } = loadApContent();
  const rows = await loadAnswerRows(supabase, userId);
  let ids: string[];
  if (input.mode === "mistakes") {
    const valid = new Set(mcqs.map((q) => q.id));
    ids = mistakes(rows, input.unit)
      .map((m) => m.questionId)
      .filter((id) => valid.has(id))
      .slice(0, MISTAKES_MAX);
  } else {
    const pool = filterQuestions(mcqs, { unit: input.unit, topic: input.topic });
    ids = pickPractice(pool, historyByQuestion(rows), input.length, `${userId}:${now.toISOString()}`);
  }
  if (ids.length === 0) return null;
  const { data, error } = await supabase
    .from("ap_attempts")
    .insert({
      user_id: userId,
      subject: SUBJECT,
      mode: input.mode,
      unit: input.unit,
      topic: input.mode === "practice" ? input.topic : null,
      question_ids: ids,
      total: ids.length,
      started_at: now.toISOString(),
    })
    .select("id")
    .single();
  if (error) fail("Pratik başlatılamadı", error.message);
  return { attemptId: data.id, questionIds: ids };
}

async function loadAttempt(supabase: Db, userId: string, attemptId: number) {
  const { data, error } = await supabase
    .from("ap_attempts")
    .select("id, question_ids, total, finished_at")
    .eq("user_id", userId)
    .eq("id", attemptId)
    .maybeSingle();
  if (error) fail("Pratik okunamadı", error.message);
  return data;
}

export const answerSchema = z.object({
  attemptId: z.number().int().positive(),
  questionId: z.string().max(40),
  chosen: z.number().int().min(0).max(3),
});

/**
 * Ana turdaki ilk cevap (AP_SPEC 5): kaydedilir, doğruysa XP.apCorrect. Aynı soruya ikinci cevap yok sayılır.
 * Doğruluk sunucuda içerikten hesaplanır.
 */
export async function submitAnswer(
  supabase: Db,
  userId: string,
  now: Date,
  input: z.infer<typeof answerSchema>,
): Promise<{ correct: boolean } | null> {
  const q = loadApContent().mcqs.find((m) => m.id === input.questionId);
  if (!q) return null;
  const attempt = await loadAttempt(supabase, userId, input.attemptId);
  if (!attempt || !attempt.question_ids.includes(q.id)) return null;
  const correct = input.chosen === q.answer;
  const { error } = await supabase.from("ap_answers").insert({
    user_id: userId,
    attempt_id: attempt.id,
    subject: SUBJECT,
    question_id: q.id,
    unit: q.unit,
    chosen: input.chosen,
    correct,
    created_at: now.toISOString(),
  });
  // Tekil kısıt: bu soru bu oturumda zaten cevaplandı (ilk cevap geçerli).
  if (error) return { correct };
  await updateApTask(supabase, userId, now, { countDelta: 1, xp: correct ? XP.apCorrect : 0 });
  return { correct };
}

/** Oturum bitişi: puan yazılır; en az 10 soruluk ve tamamen cevaplanmış oturum AP görevinin pratik şartını sağlar. */
export async function finishPractice(
  supabase: Db,
  userId: string,
  now: Date,
  attemptId: number,
): Promise<{ correct: number; total: number } | null> {
  const attempt = await loadAttempt(supabase, userId, attemptId);
  if (!attempt) return null;
  const { data: answers, error } = await supabase
    .from("ap_answers")
    .select("question_id, correct")
    .eq("user_id", userId)
    .eq("attempt_id", attemptId);
  if (error) fail("Pratik cevapları okunamadı", error.message);
  const correct = answers.filter((a) => a.correct).length;
  if (attempt.finished_at === null) {
    const { error: upErr } = await supabase
      .from("ap_attempts")
      .update({ finished_at: now.toISOString(), correct })
      .eq("id", attemptId)
      .eq("user_id", userId);
    if (upErr) fail("Pratik kaydedilemedi", upErr.message);
    const complete = answers.length >= attempt.total;
    if (complete && attempt.total >= AP_TASK_MIN_QUESTIONS) {
      await updateApTask(supabase, userId, now, { practiced: true });
    }
  }
  return { correct, total: attempt.total };
}

// --- Ana ekran, Yanlışlarım, kayıt --------------------------------------------------------------------------------

export type ApHome = {
  examDate: string;
  plan: PlanWeek[];
  week: PlanWeek | null;
  units: { id: number; title: string; title_tr: string; weight: [number, number]; total: number; seen: number; recentAccuracy: number | null }[];
  cards: { due: number; learned: number; total: number };
  mistakesCount: number;
  showRegistration: boolean;
  settings: Settings;
};

export async function loadApHome(supabase: Db, userId: string, now: Date): Promise<ApHome> {
  const { course, cards, mcqs } = loadApContent();
  const date = getStudyDate(now);
  const [settings, rows, states, due] = await Promise.all([
    loadSettings(supabase, userId),
    loadAnswerRows(supabase, userId),
    loadCardStates(supabase, userId),
    countApDue(supabase, userId, now),
  ]);
  const plan = buildPlan(date, course.exam.date, course.plan_weights);
  return {
    examDate: course.exam.date,
    plan,
    week: currentWeek(plan, date),
    units: course.units.map((u) => ({ ...u, ...unitProgress(mcqs, rows, u.id) })),
    cards: { due, learned: states.length, total: cards.length },
    mistakesCount: mistakes(rows).length,
    showRegistration: showRegistration(date, course.registration.display_last_day, settings.ap_registered_at),
    settings,
  };
}

export async function loadMistakes(
  supabase: Db,
  userId: string,
  unit: number | null,
): Promise<{ items: (Mistake & { question: ApMcq })[]; byUnit: Record<number, number> }> {
  const { mcqs } = loadApContent();
  const byId = new Map(mcqs.map((q) => [q.id, q]));
  const rows = await loadAnswerRows(supabase, userId);
  const all = mistakes(rows).filter((m) => byId.has(m.questionId));
  const byUnit: Record<number, number> = {};
  for (const m of all) byUnit[m.unit] = (byUnit[m.unit] ?? 0) + 1;
  const items = all
    .filter((m) => unit === null || m.unit === unit)
    .map((m) => ({ ...m, question: byId.get(m.questionId) as ApMcq }));
  return { items, byUnit };
}

/** "Kaydoldum" (AP_SPEC 8): kayıt hatırlatma kartını kaldırır. */
export async function markRegistered(supabase: Db, userId: string, now: Date): Promise<void> {
  const settings = await loadSettings(supabase, userId);
  if (settings.ap_registered_at) return;
  await saveSettings(supabase, userId, { ...settings, ap_registered_at: now.toISOString() });
}
