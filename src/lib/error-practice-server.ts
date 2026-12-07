import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { type AiFailReason, runAiTask } from "@/lib/ai-task";
import { NON_ENGLISH_ERROR_SOURCES, topCategories } from "@/lib/error-log";
import { loadErrorLog } from "@/lib/error-log-server";
import {
  buildOwnErrorQuestions,
  checkPracticeAnswer,
  isPracticePassing,
  PRACTICE_SIZE,
  type PracticeAnswer,
  type PracticeQuestion,
  type PracticeSource,
  practiceExamples,
  scorePractice,
} from "@/lib/error-practice";
import { errorReviewXp } from "@/lib/gamification";
import {
  errorPracticePrompt,
  errorPracticeSchema,
  errorPracticeSystem,
  mockErrorPractice,
} from "@/lib/prompts/error-practice";
import { loadSettings, loadToday, updateDayTasks } from "@/lib/study-days";
import type { Database } from "@/lib/supabase/database.types";
import type { JsonValue } from "@/lib/supabase/json";
import { getStudyDate } from "@/lib/time";

// "Hatalarımdan çalış" (SPEC 7.4): alıştırma üretimi (yapay zekâ, TEK istek; kapalıysa kendi hatalı cümlelerin)
// ve sonucun kaydı (quiz_attempts kind='error_review', Hata tekrarı görevi, XP).

type Db = SupabaseClient<Database>;

export type StartPracticeResult =
  | { status: "empty" }
  | {
      status: "ready";
      source: PracticeSource;
      questions: PracticeQuestion[];
      /** Yapay zekâ açıkken alınamadıysa nedeni (kendi hatalarınla devam edilir) */
      aiFailed?: AiFailReason;
    };

export async function startErrorPractice(supabase: Db, userId: string, now: Date): Promise<StartPracticeResult> {
  const [settings, entries] = await Promise.all([loadSettings(supabase, userId), loadErrorLog(supabase, userId, 500, { excludeSources: NON_ENGLISH_ERROR_SOURCES })]);
  if (entries.length === 0) return { status: "empty" };

  let aiFailed: AiFailReason | undefined;
  if (settings.ai_enabled) {
    const categories = topCategories(entries, 3);
    const input = { categories, examples: practiceExamples(entries, categories) };
    const res = await runAiTask({
      supabase,
      userId,
      now,
      aiEnabled: true,
      feature: "error_practice",
      schema: errorPracticeSchema,
      system: errorPracticeSystem(settings.cefr),
      prompt: errorPracticePrompt(input),
      mock: () => mockErrorPractice(input),
    });
    if (res.ok) {
      const questions = res.data.questions.slice(0, PRACTICE_SIZE).map((q, i) => ({
        id: String(i + 1),
        kind: q.kind,
        prompt: q.prompt,
        answer: q.answer,
        accepted: q.accepted,
        category: q.category,
        explanationTr: q.explanation_tr,
      }));
      return { status: "ready", source: "ai", questions };
    }
    aiFailed = res.reason;
  }
  const questions = buildOwnErrorQuestions(entries);
  if (questions.length === 0) return { status: "empty" };
  return { status: "ready", source: "own", questions, ...(aiFailed ? { aiFailed } : {}) };
}

export type SubmitPracticeResult = {
  xpGained: number;
  correct: number;
  total: number;
  percent: number;
  dayJustCompleted: boolean;
};

/**
 * Alıştırma sonucunu kaydeder. Sonuçlar sunucuda yeniden hesaplanır (itiraz edilen doğru sayılır).
 * Hata tekrarı görevi tamamlanır; XP: doğru başına 3, bugünün ilk alıştırmasında +20.
 * Alıştırmadaki yanlışlar hata defterine yazılmaz (yeni hata değil).
 */
export async function submitErrorPractice(
  supabase: Db,
  userId: string,
  now: Date,
  input: { source: PracticeSource; questions: PracticeQuestion[]; answers: Omit<PracticeAnswer, "result">[] },
): Promise<SubmitPracticeResult> {
  const date = getStudyDate(now);
  const byId = new Map(input.questions.map((q) => [q.id, q]));
  const answers: (PracticeAnswer & { question: PracticeQuestion })[] = input.answers.flatMap((a) => {
    const q = byId.get(a.questionId);
    return q ? [{ ...a, question: q, result: checkPracticeAnswer(a.answer, q) }] : [];
  });
  const score = scorePractice(answers);
  const before = await loadToday(supabase, userId, now);
  const firstToday = !before.tasks.error_review?.done;

  const { error } = await supabase.from("quiz_attempts").insert({
    user_id: userId,
    created_at: now.toISOString(),
    kind: "error_review",
    study_date: date,
    score: score.percent,
    items: answers.map((a) => ({
      source: input.source,
      kind: a.question.kind,
      category: a.question.category,
      prompt: a.question.prompt,
      expected: a.question.answer,
      answer: a.answer,
      result: a.result,
      appealed: a.appealed,
      final: isPracticePassing(a) ? "correct" : "wrong",
    })) as unknown as JsonValue,
  });
  if (error) throw new Error(`Alıştırma kaydedilemedi: ${error.message}`);

  const xpGained = errorReviewXp(score.correct, firstToday);
  await updateDayTasks(
    supabase,
    userId,
    date,
    (tasks) => ({ ...tasks, error_review: { done: true, count: (tasks.error_review?.count ?? 0) + 1 } }),
    { xpDelta: xpGained },
  );
  const after = await loadToday(supabase, userId, now);
  return {
    xpGained,
    ...score,
    dayJustCompleted: before.day.completed_at === null && after.day.completed_at !== null,
  };
}
