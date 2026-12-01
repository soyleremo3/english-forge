import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { type AiFailReason, runAiTask } from "@/lib/ai-task";
import { toLogItemsFromText } from "@/lib/error-log";
import { logErrors } from "@/lib/error-log-server";
import { journalXp } from "@/lib/gamification";
import {
  ieltsTask1DataPrompt,
  ieltsTask1DataSchema,
  ieltsTask1DataSystem,
  mockTask1Data,
} from "@/lib/prompts/ielts-task1-data";
import {
  ieltsTask2TopicPrompt,
  ieltsTask2TopicSchema,
  ieltsTask2TopicSystem,
  mockTask2Topic,
} from "@/lib/prompts/ielts-task2-topic";
import {
  ieltsWritingFeedbackPrompt,
  ieltsWritingFeedbackSchema,
  ieltsWritingFeedbackSystem,
  mockIeltsWritingFeedback,
} from "@/lib/prompts/ielts-writing-feedback";
import { loadSettings, loadToday, saveSettings, updateDayTasks } from "@/lib/study-days";
import type { Database } from "@/lib/supabase/database.types";
import type { JsonValue } from "@/lib/supabase/json";
import { countWords } from "@/lib/text/word-count";
import { getStudyDate, type IsoDate } from "@/lib/time";
import { bankTask1Data, bankTask2, task1Prompt } from "./banks";
import { CHART_TYPES, type ChartType, obtainTask1Data } from "./chart-data";
import { buildIeltsFeedback, type IeltsFeedback, parseIeltsFeedback, splitParagraphs } from "./feedback";
import { type IeltsPrompt, ieltsPromptSchema, TASK2_TYPES } from "./prompt";
import { practicePromptSchema, practiceResultSchema } from "./practice";
import { speakingPromptSchema, speakingPromptText } from "./speaking";
import {
  IELTS_MAX_DURATION_SECONDS,
  type IeltsKind,
  ieltsKindSchema,
  IELTS_RESPONSE_MAX,
  ieltsJournalProgress,
  overtimeMinutes,
  overtimeSeconds,
  timeLimitSeconds,
  WRITING_KINDS,
  WRITING_TASKS,
  type WritingKind,
  writingKindSchema,
} from "./tasks";

// IELTS Writing (SPEC 9.1) ve bütün türlerin deneme geçmişi (SPEC 9.5): konu üretimi (Task 1 verisi / Task 2 konusu), kayıt + Günlük yazı görevi + XP,
// tek istekli geri bildirim, deneme geçmişi ve sınav tarihi / hedef band ayarı.

type Db = SupabaseClient<Database>;

function fail(what: string, detail: string): never {
  throw new Error(`${what}: ${detail}`);
}

const RECENT_LIMIT = 20;

export type IeltsAttemptListItem = {
  id: string;
  kind: IeltsKind;
  studyDate: IsoDate;
  promptText: string;
  wordCount: number;
  durationSeconds: number;
  overtimeSeconds: number;
  band: number | null;
  /** Reading/Listening puanı; diğer türlerde null */
  score: { correct: number; total: number } | null;
  createdAt: string;
};

export type IeltsAttempt = Omit<IeltsAttemptListItem, "kind" | "score"> & {
  kind: WritingKind;
  prompt: IeltsPrompt;
  response: string;
  timeLimitSeconds: number;
  sentToAi: boolean;
  feedback: IeltsFeedback | null;
};

function asWritingKind(kind: string): WritingKind | null {
  const parsed = writingKindSchema.safeParse(kind);
  return parsed.success ? parsed.data : null;
}

/** Son denemelerin konu metinleri ve Task 1 başlıkları (aynı konu art arda gelmesin). */
async function recentPrompts(supabase: Db, userId: string, kind: WritingKind): Promise<IeltsPrompt[]> {
  const { data, error } = await supabase
    .from("ielts_attempts")
    .select("prompt")
    .eq("user_id", userId)
    .eq("kind", kind)
    .order("created_at", { ascending: false })
    .limit(RECENT_LIMIT);
  if (error) fail("Denemeler okunamadı", error.message);
  return data.flatMap((r) => {
    const p = ieltsPromptSchema.safeParse(r.prompt);
    return p.success ? [p.data] : [];
  });
}

export type GeneratedPrompt = {
  prompt: IeltsPrompt;
  /** Yapay zekâ istendi ama kullanılamadı (banka kullanıldı) */
  aiFallback: boolean;
};

/**
 * Yeni konu (SPEC 9.1). Task 1: yapay zekâ açıksa veri üretilir (geçersizse bir kez daha, yine olmazsa banka);
 * kapalıysa doğrudan banka. Task 2: varsayılan bankadan; `useAi` ile yapay zekâ konu üretir (başarısızsa banka).
 */
export async function generateWritingPrompt(
  supabase: Db,
  userId: string,
  now: Date,
  kind: WritingKind,
  useAi: boolean,
): Promise<GeneratedPrompt> {
  const settings = await loadSettings(supabase, userId);
  const recent = await recentPrompts(supabase, userId, kind);

  if (kind === "writing_task1") {
    const recentTitles = recent.flatMap((p) => (p.task === "writing_task1" ? [p.chart.title] : []));
    const lastType = recent[0]?.task === "writing_task1" ? recent[0].chart.chart_type : null;
    const types = CHART_TYPES.filter((t) => t !== lastType);
    const chartType: ChartType = types[Math.floor(Math.random() * types.length)] ?? "bar";
    const request = { chart_type: chartType, avoid: recentTitles.slice(0, 10) };
    let aiTried = false;
    const res = await obtainTask1Data(
      async () => {
        if (!settings.ai_enabled) return { ok: false };
        aiTried = true;
        const r = await runAiTask({
          supabase,
          userId,
          now,
          aiEnabled: true,
          feature: "ielts_task1_data",
          schema: ieltsTask1DataSchema,
          system: ieltsTask1DataSystem(),
          prompt: ieltsTask1DataPrompt(request),
          mock: () => ({ ...mockTask1Data() }),
        });
        return r.ok ? { ok: true, data: r.data } : { ok: false };
      },
      () => bankTask1Data(recentTitles),
    );
    return { prompt: task1Prompt(res.data, res.origin), aiFallback: aiTried && res.origin === "bank" };
  }

  const recentTexts = recent.map((p) => p.text);
  if (useAi && settings.ai_enabled) {
    const type = TASK2_TYPES[Math.floor(Math.random() * TASK2_TYPES.length)] ?? "opinion";
    const r = await runAiTask({
      supabase,
      userId,
      now,
      aiEnabled: true,
      feature: "ielts_task2_topic",
      schema: ieltsTask2TopicSchema,
      system: ieltsTask2TopicSystem(settings.cefr),
      prompt: ieltsTask2TopicPrompt({ task2_type: type, avoid: recentTexts.slice(0, 10) }),
      mock: mockTask2Topic,
    });
    if (r.ok) return { prompt: { task: "writing_task2", text: r.data.text, origin: "ai", task2_type: type }, aiFallback: false };
    return { prompt: bankTask2(recentTexts), aiFallback: true };
  }
  return { prompt: bankTask2(recentTexts), aiFallback: useAi };
}

export const saveAttemptInputSchema = z.object({
  kind: z.enum(WRITING_KINDS),
  prompt: ieltsPromptSchema,
  response: z.string().trim().min(1).max(IELTS_RESPONSE_MAX),
  elapsedSeconds: z.number().int().min(0).max(IELTS_MAX_DURATION_SECONDS),
});
export type SaveAttemptInput = z.infer<typeof saveAttemptInputSchema>;

export type FeedbackStatus = { ok: true } | { ok: false; reason: AiFailReason };

export type SaveAttemptResult = {
  id: string;
  xpGained: number;
  dayJustCompleted: boolean;
  feedback: FeedbackStatus;
};

/**
 * Denemeyi HER durumda kaydeder; asgari kelimeye ulaştıysa Günlük yazı görevini tamamlar (+30 XP, günlük yazı ile ortak,
 * günde bir kez). Ardından geri bildirim TEK istekle alınır; alınamazsa metin kayıtlı kalır, sonra istenebilir.
 */
export async function saveIeltsAttempt(
  supabase: Db,
  userId: string,
  now: Date,
  input: SaveAttemptInput,
): Promise<SaveAttemptResult> {
  if (input.prompt.task !== input.kind) fail("Geçersiz deneme", "tür ve konu uyuşmuyor");
  const today = getStudyDate(now);
  const wordCount = countWords(input.response);
  const limit = timeLimitSeconds(input.kind);
  const before = await loadToday(supabase, userId, now);

  const { data, error } = await supabase
    .from("ielts_attempts")
    .insert({
      user_id: userId,
      kind: input.kind,
      study_date: today,
      prompt: input.prompt as unknown as JsonValue,
      response: input.response,
      word_count: wordCount,
      duration_seconds: input.elapsedSeconds,
      time_limit_seconds: limit,
      overtime_seconds: overtimeSeconds(input.elapsedSeconds, limit),
      created_at: now.toISOString(),
      updated_at: now.toISOString(),
    })
    .select("id")
    .single();
  if (error) fail("Deneme kaydedilemedi", error.message);

  const progress = ieltsJournalProgress(before.tasks.journal, wordCount, WRITING_TASKS[input.kind].minWords);
  const xpGained = journalXp(progress.firstDone);
  if (progress.count !== (before.tasks.journal?.count ?? 0) || progress.firstDone) {
    await updateDayTasks(
      supabase,
      userId,
      today,
      (tasks) => ({ ...tasks, journal: { done: progress.done, count: progress.count } }),
      { xpDelta: xpGained },
    );
  }
  const after = await loadToday(supabase, userId, now);

  const feedback = await requestIeltsFeedback(supabase, userId, now, data.id);
  return {
    id: data.id,
    xpGained,
    dayJustCompleted: before.day.completed_at === null && after.day.completed_at !== null,
    feedback,
  };
}

const ATTEMPT_COLUMNS =
  "id, kind, study_date, prompt, response, word_count, duration_seconds, time_limit_seconds, overtime_seconds, band_estimate, sent_to_ai, feedback, created_at" as const;

export async function getIeltsAttempt(supabase: Db, userId: string, id: string): Promise<IeltsAttempt | null> {
  const { data, error } = await supabase
    .from("ielts_attempts")
    .select(ATTEMPT_COLUMNS)
    .eq("user_id", userId)
    .eq("id", id)
    .maybeSingle();
  if (error) fail("Deneme okunamadı", error.message);
  if (!data) return null;
  const kind = asWritingKind(data.kind);
  const prompt = ieltsPromptSchema.safeParse(data.prompt);
  if (!kind || !prompt.success) return null;
  return {
    id: data.id,
    kind,
    studyDate: data.study_date,
    prompt: prompt.data,
    promptText: prompt.data.text,
    response: data.response,
    wordCount: data.word_count,
    durationSeconds: data.duration_seconds,
    timeLimitSeconds: data.time_limit_seconds,
    overtimeSeconds: data.overtime_seconds,
    band: data.band_estimate === null ? null : Number(data.band_estimate),
    sentToAi: data.sent_to_ai,
    feedback: parseIeltsFeedback(data.feedback),
    createdAt: data.created_at,
  };
}

/** Deneme geçmişi: bütün türler (SPEC 9.5). Cevaplanmamış Reading/Listening alıştırmaları da görünür ("Cevaplanmadı"). */
export async function listIeltsAttempts(supabase: Db, userId: string, limit = 50): Promise<IeltsAttemptListItem[]> {
  const { data, error } = await supabase
    .from("ielts_attempts")
    .select("id, kind, study_date, prompt, feedback, word_count, duration_seconds, overtime_seconds, band_estimate, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) fail("Denemeler okunamadı", error.message);
  return data.flatMap((r) => {
    const kind = ieltsKindSchema.safeParse(r.kind);
    if (!kind.success) return [];
    return [
      {
        id: r.id,
        kind: kind.data,
        studyDate: r.study_date,
        promptText: attemptPromptText(r.prompt),
        wordCount: r.word_count,
        durationSeconds: r.duration_seconds,
        overtimeSeconds: r.overtime_seconds,
        band: r.band_estimate === null ? null : Number(r.band_estimate),
        score: practiceScore(r.feedback),
        createdAt: r.created_at,
      },
    ];
  });
}

/** Bir denemenin türü (sayfa yönlendirmesi için); bulunamazsa null. */
export async function ieltsAttemptKind(supabase: Db, userId: string, id: string): Promise<IeltsKind | null> {
  const { data, error } = await supabase.from("ielts_attempts").select("kind").eq("user_id", userId).eq("id", id).maybeSingle();
  if (error) fail("Deneme okunamadı", error.message);
  const kind = ieltsKindSchema.safeParse(data?.kind);
  return kind.success ? kind.data : null;
}

function attemptPromptText(raw: unknown): string {
  const writing = ieltsPromptSchema.safeParse(raw);
  if (writing.success) return writing.data.text;
  const speaking = speakingPromptSchema.safeParse(raw);
  if (speaking.success) return speakingPromptText(speaking.data);
  const practice = practicePromptSchema.safeParse(raw);
  if (practice.success) return practice.data.set.title;
  return "";
}

function practiceScore(raw: unknown): { correct: number; total: number } | null {
  const r = practiceResultSchema.safeParse(raw);
  return r.success ? { correct: r.data.correct, total: r.data.total } : null;
}

/**
 * Kaydedilmiş denemenin geri bildirimi (TEK istek). Sonuç feedback/bands/band_estimate'e yazılır, hatalar hata
 * defterine (`ielts_writing`). Zaten geri bildirimi olan deneme için yeniden istek yapılmaz.
 */
export async function requestIeltsFeedback(supabase: Db, userId: string, now: Date, id: string): Promise<FeedbackStatus> {
  const attempt = await getIeltsAttempt(supabase, userId, id);
  if (!attempt) fail("Deneme bulunamadı", id);
  if (attempt.feedback) return { ok: true };

  const settings = await loadSettings(supabase, userId);
  const input = {
    task: attempt.kind,
    question: attempt.prompt.text,
    chart: attempt.prompt.task === "writing_task1" ? attempt.prompt.chart : null,
    paragraphs: splitParagraphs(attempt.response),
    word_count: attempt.wordCount,
    min_words: WRITING_TASKS[attempt.kind].minWords,
    minutes_over_time_limit: overtimeMinutes(attempt.overtimeSeconds),
  };
  const res = await runAiTask({
    supabase,
    userId,
    now,
    aiEnabled: settings.ai_enabled,
    feature: "ielts_writing_feedback",
    schema: ieltsWritingFeedbackSchema,
    system: ieltsWritingFeedbackSystem(attempt.kind, settings.cefr),
    prompt: ieltsWritingFeedbackPrompt(input),
    mock: () => mockIeltsWritingFeedback(input),
  });
  if (!res.ok) return res;

  const feedback = buildIeltsFeedback(res.data, attempt.response);
  const { data, error } = await supabase
    .from("ielts_attempts")
    .update({
      feedback: feedback as unknown as JsonValue,
      bands: feedback.inappropriate ? null : (feedback.criteria as unknown as JsonValue),
      band_estimate: feedback.inappropriate ? null : feedback.band,
      sent_to_ai: true,
      updated_at: now.toISOString(),
    })
    .eq("user_id", userId)
    .eq("id", id)
    .is("feedback", null)
    .select("id");
  if (error) fail("Geri bildirim kaydedilemedi", error.message);
  // Aynı anda iki istek geldiyse hatalar yalnızca bir kez deftere yazılır.
  if (data.length > 0) await logErrors(supabase, "ielts_writing", toLogItemsFromText(feedback.errors, attempt.response), now);
  return { ok: true };
}

export const ieltsGoalSchema = z.object({
  date: z.iso.date().nullable(),
  band: z
    .number()
    .min(4)
    .max(9)
    .refine((n) => Number.isInteger(n * 2))
    .nullable(),
});

/** Sınav tarihi ve hedef band (profiles.settings). Boş = belirlenmedi. */
export async function saveIeltsGoal(supabase: Db, userId: string, goal: z.infer<typeof ieltsGoalSchema>): Promise<void> {
  const settings = await loadSettings(supabase, userId);
  await saveSettings(supabase, userId, { ...settings, ielts_target_date: goal.date, ielts_target_band: goal.band });
}
