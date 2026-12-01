import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { AiFile } from "@/lib/ai";
import { aiCallsToday, aiDailyLimit } from "@/lib/ai-budget";
import { type AiFailReason, runAiTask } from "@/lib/ai-task";
import { toLogItemsFromText } from "@/lib/error-log";
import { logErrors } from "@/lib/error-log-server";
import { speakingXp } from "@/lib/gamification";
import { ielts432Prompt, ielts432Schema, ielts432System, mockIelts432 } from "@/lib/prompts/ielts-432";
import {
  ieltsSpeakingFeedbackPrompt,
  ieltsSpeakingFeedbackSchema,
  ieltsSpeakingFeedbackSystem,
  mockIeltsSpeakingFeedback,
  type SpeakingFeedbackInput,
} from "@/lib/prompts/ielts-speaking-feedback";
import {
  ieltsSpeakingCardSchema,
  ieltsSpeakingCardSystem,
  ieltsSpeakingPart1Schema,
  ieltsSpeakingPart1System,
  ieltsSpeakingTopicPrompt,
  mockSpeakingCard,
  mockSpeakingPart1,
} from "@/lib/prompts/ielts-speaking-topic";
import { geminiAudioMime, MAX_AUDIO_REQUEST_BYTES } from "@/lib/speaking/audio-format";
import { CLIP_COUNT, CLIP_LIMIT_SECONDS, maxClipSeconds, ROUNDS_432, speakingTaskProgress } from "@/lib/speaking/limits";
import { loadSettings, loadToday, saveSettings, updateDayTasks } from "@/lib/study-days";
import type { Database } from "@/lib/supabase/database.types";
import type { JsonValue } from "@/lib/supabase/json";
import { countWords } from "@/lib/text/word-count";
import { SPEAKING_TASK_SECONDS } from "@/lib/today/tasks";
import { getStudyDate } from "@/lib/time";
import {
  bankCard,
  bankPart1,
  buildSpeakingAi,
  type CardShape,
  joinTranscripts,
  type PartPrompt,
  part1Prompt,
  part2Prompt,
  part3Prompt,
  parseResult432,
  parseSpeakingResult,
  promptQuestions,
  type Result432,
  type SpeakingClip,
  type SpeakingPrompt,
  speakingPromptSchema,
  speakingPromptText,
  type SpeakingResult,
  TRANSCRIPT_SOURCES,
  totalSeconds,
} from "./speaking";
import type { SpeakingPart } from "./tasks";

// IELTS Speaking ve 4/3/2 (SPEC 9.2, 9.3): konu, kayıt + Konuşma görevi + XP, tek istekli ses değerlendirmesi.
// Ses dosyaları SUNUCUYA KAYDEDİLMEZ: yalnızca değerlendirme isteğinde bellekte kullanılır, transkript ve geri bildirim
// saklanır. Ses ilk kez gönderilmeden önce bilgi notu onaylanmış olmalıdır (settings.speaking_ai_notice_at).

type Db = SupabaseClient<Database>;

function fail(what: string, detail: string): never {
  throw new Error(`${what}: ${detail}`);
}

/** Ses değerlendirmesi uzun sürebilir (SPEC 7.1'deki 20 sn yerine). */
const AUDIO_TIMEOUT_MS = 60_000;

export type SpeakingPageState = {
  /** Yapay zekâ açık ve bugünkü bütçe dolmamış: ses gönderilebilir */
  aiAvailable: boolean;
  /** Bilgi notu daha önce onaylandı */
  noticeAccepted: boolean;
};

export async function speakingPageState(supabase: Db, userId: string, now: Date): Promise<SpeakingPageState> {
  const settings = await loadSettings(supabase, userId);
  const budgetLeft = settings.ai_enabled ? (await aiCallsToday(supabase, userId, now)) < aiDailyLimit() : false;
  return { aiAvailable: settings.ai_enabled && budgetLeft, noticeAccepted: settings.speaking_ai_notice_at !== null };
}

/** Bilgi notunun onayı (SPEC 9.2): bir kez kaydedilir, tekrar sorulmaz. */
export async function acceptSpeakingNotice(supabase: Db, userId: string, now: Date): Promise<void> {
  const settings = await loadSettings(supabase, userId);
  if (settings.speaking_ai_notice_at) return;
  await saveSettings(supabase, userId, { ...settings, speaking_ai_notice_at: now.toISOString() });
}

// --- Konu ------------------------------------------------------------------------------------------------

const RECENT_LIMIT = 20;

async function recentTopics(supabase: Db, userId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from("ielts_attempts")
    .select("prompt")
    .eq("user_id", userId)
    .in("kind", ["speaking_part1", "speaking_part2", "speaking_part3", "speaking_432"])
    .order("created_at", { ascending: false })
    .limit(RECENT_LIMIT);
  if (error) fail("Denemeler okunamadı", error.message);
  return data.flatMap((r) => {
    const p = speakingPromptSchema.safeParse(r.prompt);
    return p.success ? [speakingPromptText(p.data)] : [];
  });
}

export type GeneratedSpeakingPrompt = { prompt: PartPrompt; aiFallback: boolean };

/**
 * Yeni Speaking konusu: varsayılan bankadan; `useAi` ile yapay zekâ üretir (başarısızsa banka). Part 3 için
 * `fromAttemptId` verilirse aynı Part 2 kartı kullanılır (SPEC 9.2).
 */
export async function generateSpeakingPrompt(
  supabase: Db,
  userId: string,
  now: Date,
  part: SpeakingPart,
  useAi: boolean,
  fromAttemptId?: string,
): Promise<GeneratedSpeakingPrompt> {
  if (part === "speaking_part3" && fromAttemptId) {
    const card = await cardFromAttempt(supabase, userId, fromAttemptId);
    if (card) return { prompt: part3Prompt(card.card, card.origin), aiFallback: false };
  }
  const settings = await loadSettings(supabase, userId);
  const recent = await recentTopics(supabase, userId);
  const avoid = recent.slice(0, 10);
  const wantAi = useAi && settings.ai_enabled;

  if (part === "speaking_part1") {
    if (wantAi) {
      const r = await runAiTask({
        supabase,
        userId,
        now,
        aiEnabled: true,
        feature: "ielts_speaking_topic",
        schema: ieltsSpeakingPart1Schema,
        system: ieltsSpeakingPart1System(settings.cefr),
        prompt: ieltsSpeakingTopicPrompt({ avoid }),
        mock: mockSpeakingPart1,
      });
      if (r.ok) return { prompt: part1Prompt(r.data, "ai"), aiFallback: false };
    }
    return { prompt: part1Prompt(bankPart1(recent), "bank"), aiFallback: useAi };
  }

  let card: CardShape = bankCard(recent);
  let origin: "ai" | "bank" = "bank";
  let aiFallback = useAi;
  if (wantAi) {
    const r = await runAiTask({
      supabase,
      userId,
      now,
      aiEnabled: true,
      feature: "ielts_speaking_topic",
      schema: ieltsSpeakingCardSchema,
      system: ieltsSpeakingCardSystem(settings.cefr),
      prompt: ieltsSpeakingTopicPrompt({ avoid }),
      mock: mockSpeakingCard,
    });
    if (r.ok) {
      card = r.data;
      origin = "ai";
      aiFallback = false;
    }
  }
  return { prompt: part === "speaking_part2" ? part2Prompt(card, origin) : part3Prompt(card, origin), aiFallback };
}

async function cardFromAttempt(
  supabase: Db,
  userId: string,
  id: string,
): Promise<{ card: CardShape; origin: "ai" | "bank" } | null> {
  const { data, error } = await supabase
    .from("ielts_attempts")
    .select("prompt")
    .eq("user_id", userId)
    .eq("id", id)
    .maybeSingle();
  if (error || !data) return null;
  const p = speakingPromptSchema.safeParse(data.prompt);
  if (!p.success || (p.data.task !== "speaking_part2" && p.data.task !== "speaking_part3")) return null;
  return { card: p.data.card, origin: p.data.origin === "ai" ? "ai" : "bank" };
}

// --- Ses dosyaları ----------------------------------------------------------------------------------------

/** FormData'daki ses dosyalarını doğrular (tür, toplam boyut) ve Gemini'ye uygun hale getirir. */
export async function readAudioFiles(files: readonly File[]): Promise<AiFile[] | null> {
  let total = 0;
  const out: AiFile[] = [];
  for (const f of files) {
    const mediaType = geminiAudioMime(f.type);
    if (!mediaType || f.size === 0) return null;
    total += f.size;
    if (total > MAX_AUDIO_REQUEST_BYTES) return null;
    out.push({ data: new Uint8Array(await f.arrayBuffer()), mediaType, label: `Recording ${out.length + 1}` });
  }
  return out;
}

// --- Kayıt ------------------------------------------------------------------------------------------------

const clipInput = z.object({
  seconds: z.number().int().min(0).max(600),
  transcript: z.string().trim().max(4000).nullable(),
});

export const saveSpeakingInputSchema = z.object({
  prompt: speakingPromptSchema,
  clips: z.array(clipInput).min(1).max(4),
  /** Tarayıcı transkripti varsa "browser", yoksa "none" (yapay zekâ transkripti sunucuda gelir) */
  transcriptSource: z.enum(TRANSCRIPT_SOURCES).exclude(["ai"]),
});
export type SaveSpeakingInput = z.infer<typeof saveSpeakingInputSchema>;

export type EvalStatus = { ok: true } | { ok: false; reason: AiFailReason | "notice" | "audio" };

export type SaveSpeakingResult = {
  id: string;
  xpGained: number;
  dayJustCompleted: boolean;
  /** Ses gönderilmediyse null */
  evaluation: EvalStatus | null;
};

function clipsValid(input: SaveSpeakingInput): boolean {
  const p = input.prompt;
  if (p.task === "speaking_432") {
    return input.clips.length === 3 && input.clips.every((c, i) => c.seconds <= maxClipSeconds(ROUNDS_432[i]!));
  }
  return (
    input.clips.length === CLIP_COUNT[p.task] && input.clips.every((c) => c.seconds <= maxClipSeconds(CLIP_LIMIT_SECONDS[p.task]))
  );
}

/**
 * Speaking ya da 4/3/2 denemesini HER durumda kaydeder; Konuşma görevine günün konuşma süresini ekler (120 sn'de
 * tamamlanır, +30 XP günde bir kez). Ses verildiyse ardından TEK istekle değerlendirilir.
 */
export async function saveSpeakingAttempt(
  supabase: Db,
  userId: string,
  now: Date,
  input: SaveSpeakingInput,
  audio: readonly AiFile[] | null,
): Promise<SaveSpeakingResult> {
  if (!clipsValid(input)) fail("Geçersiz deneme", "kayıt sayısı ya da süresi uygun değil");
  const today = getStudyDate(now);
  const clips: SpeakingClip[] = input.clips.map((c) => ({
    seconds: c.seconds,
    transcript: input.transcriptSource === "browser" && c.transcript ? c.transcript : null,
  }));
  const seconds = totalSeconds(clips);
  const response = joinTranscripts(clips);
  const feedback: SpeakingResult | Result432 =
    input.prompt.task === "speaking_432"
      ? { rounds: clips, transcript_source: response ? input.transcriptSource : "none", comment_tr: null }
      : { clips, transcript_source: response ? input.transcriptSource : "none", ai: null };
  const before = await loadToday(supabase, userId, now);

  const { data, error } = await supabase
    .from("ielts_attempts")
    .insert({
      user_id: userId,
      kind: input.prompt.task,
      study_date: today,
      prompt: input.prompt as unknown as JsonValue,
      response,
      word_count: countWords(response),
      duration_seconds: seconds,
      time_limit_seconds: 0,
      overtime_seconds: 0,
      feedback: feedback as unknown as JsonValue,
      created_at: now.toISOString(),
      updated_at: now.toISOString(),
    })
    .select("id")
    .single();
  if (error) fail("Deneme kaydedilemedi", error.message);

  const progress = speakingTaskProgress(before.tasks.speaking, seconds, SPEAKING_TASK_SECONDS);
  const xpGained = speakingXp(progress.firstDone);
  await updateDayTasks(
    supabase,
    userId,
    today,
    (tasks) => ({ ...tasks, speaking: { done: progress.done, count: progress.count } }),
    { xpDelta: xpGained },
  );
  const after = await loadToday(supabase, userId, now);

  const evaluation = audio ? await evaluateSpeaking(supabase, userId, now, data.id, audio) : null;
  return {
    id: data.id,
    xpGained,
    dayJustCompleted: before.day.completed_at === null && after.day.completed_at !== null,
    evaluation,
  };
}

type AttemptRow = { id: string; kind: string; prompt: SpeakingPrompt; feedback: unknown; sent_to_ai: boolean };

async function loadSpeakingRow(supabase: Db, userId: string, id: string): Promise<AttemptRow | null> {
  const { data, error } = await supabase
    .from("ielts_attempts")
    .select("id, kind, prompt, feedback, sent_to_ai")
    .eq("user_id", userId)
    .eq("id", id)
    .maybeSingle();
  if (error) fail("Deneme okunamadı", error.message);
  if (!data) return null;
  const prompt = speakingPromptSchema.safeParse(data.prompt);
  if (!prompt.success) return null;
  return { id: data.id, kind: data.kind, prompt: prompt.data, feedback: data.feedback, sent_to_ai: data.sent_to_ai };
}

/**
 * Kaydedilmiş denemenin sesini TEK istekle değerlendirir (SPEC 9.2, 9.3). Bilgi notu onaylanmamışsa ses gönderilmez.
 * Zaten değerlendirilmiş denemede yeniden istek yapılmaz. Hatalar hata defterine (`speaking`) yazılır.
 */
export async function evaluateSpeaking(
  supabase: Db,
  userId: string,
  now: Date,
  id: string,
  audio: readonly AiFile[],
): Promise<EvalStatus> {
  const row = await loadSpeakingRow(supabase, userId, id);
  if (!row) fail("Deneme bulunamadı", id);
  if (row.sent_to_ai) return { ok: true };
  const settings = await loadSettings(supabase, userId);
  if (!settings.ai_enabled) return { ok: false, reason: "disabled" };
  if (!settings.speaking_ai_notice_at) return { ok: false, reason: "notice" };

  if (row.prompt.task === "speaking_432") {
    const prev = parseResult432(row.feedback);
    if (!prev || audio.length !== 3) return { ok: false, reason: "audio" };
    const input = { topic: row.prompt.topic, round_seconds: prev.rounds.map((r) => r.seconds) };
    const res = await runAiTask({
      supabase,
      userId,
      now,
      aiEnabled: true,
      feature: "ielts_432_transcript",
      schema: ielts432Schema,
      system: ielts432System(settings.cefr),
      prompt: ielts432Prompt(input),
      files: audio,
      timeoutMs: AUDIO_TIMEOUT_MS,
      mock: mockIelts432,
    });
    if (!res.ok) return res;
    const rounds = prev.rounds.map((r, i) => ({ seconds: r.seconds, transcript: (res.data.transcripts[i] ?? "").trim() }));
    const next: Result432 = { rounds, transcript_source: "ai", comment_tr: res.data.comment_tr };
    await writeEvaluation(supabase, userId, now, id, next, joinTranscripts(rounds), null);
    return { ok: true };
  }

  const prev = parseSpeakingResult(row.feedback);
  const part = row.prompt.task;
  if (!prev || audio.length !== CLIP_COUNT[part]) return { ok: false, reason: "audio" };
  const questions =
    row.prompt.task === "speaking_part2"
      ? [`${row.prompt.card.topic} You should say: ${row.prompt.card.points.join("; ")}`]
      : promptQuestions(row.prompt);
  const input: SpeakingFeedbackInput = { part, questions, clip_seconds: prev.clips.map((c) => c.seconds) };
  const res = await runAiTask({
    supabase,
    userId,
    now,
    aiEnabled: true,
    feature: "ielts_speaking_feedback",
    schema: ieltsSpeakingFeedbackSchema,
    system: ieltsSpeakingFeedbackSystem(part, settings.cefr),
    prompt: ieltsSpeakingFeedbackPrompt(input),
    files: audio,
    timeoutMs: AUDIO_TIMEOUT_MS,
    mock: () => mockIeltsSpeakingFeedback(input),
  });
  if (!res.ok) return res;
  const ai = buildSpeakingAi(res.data);
  const clips = prev.clips.map((c, i) => ({ seconds: c.seconds, transcript: (res.data.transcripts[i] ?? "").trim() }));
  const next: SpeakingResult = { clips, transcript_source: "ai", ai };
  const response = joinTranscripts(clips);
  const written = await writeEvaluation(supabase, userId, now, id, next, response, ai.inappropriate ? null : ai);
  if (written && !ai.inappropriate) await logErrors(supabase, "speaking", toLogItemsFromText(ai.errors, response), now);
  return { ok: true };
}

async function writeEvaluation(
  supabase: Db,
  userId: string,
  now: Date,
  id: string,
  feedback: SpeakingResult | Result432,
  response: string,
  ai: SpeakingResult["ai"],
): Promise<boolean> {
  const { data, error } = await supabase
    .from("ielts_attempts")
    .update({
      feedback: feedback as unknown as JsonValue,
      response,
      word_count: countWords(response),
      bands: ai ? (ai.criteria as unknown as JsonValue) : null,
      band_estimate: ai ? ai.band : null,
      sent_to_ai: true,
      updated_at: now.toISOString(),
    })
    .eq("user_id", userId)
    .eq("id", id)
    // Aynı anda iki istek geldiyse yalnızca biri yazar (hatalar da bir kez deftere düşer).
    .eq("sent_to_ai", false)
    .select("id");
  if (error) fail("Değerlendirme kaydedilemedi", error.message);
  return data.length > 0;
}

// --- Okuma ------------------------------------------------------------------------------------------------

export type SpeakingAttemptView =
  | {
      id: string;
      kind: SpeakingPart;
      prompt: PartPrompt;
      result: SpeakingResult;
      band: number | null;
      sentToAi: boolean;
      studyDate: string;
      durationSeconds: number;
    }
  | {
      id: string;
      kind: "speaking_432";
      prompt: Extract<SpeakingPrompt, { task: "speaking_432" }>;
      result: Result432;
      band: null;
      sentToAi: boolean;
      studyDate: string;
      durationSeconds: number;
    };

export async function getSpeakingAttempt(supabase: Db, userId: string, id: string): Promise<SpeakingAttemptView | null> {
  const { data, error } = await supabase
    .from("ielts_attempts")
    .select("id, kind, prompt, feedback, band_estimate, sent_to_ai, study_date, duration_seconds")
    .eq("user_id", userId)
    .eq("id", id)
    .maybeSingle();
  if (error) fail("Deneme okunamadı", error.message);
  if (!data) return null;
  const prompt = speakingPromptSchema.safeParse(data.prompt);
  if (!prompt.success || prompt.data.task !== data.kind) return null;
  const base = { id: data.id, sentToAi: data.sent_to_ai, studyDate: data.study_date, durationSeconds: data.duration_seconds };
  if (prompt.data.task === "speaking_432") {
    const result = parseResult432(data.feedback);
    return result ? { ...base, kind: "speaking_432", prompt: prompt.data, result, band: null } : null;
  }
  const result = parseSpeakingResult(data.feedback);
  if (!result) return null;
  return {
    ...base,
    kind: prompt.data.task,
    prompt: prompt.data,
    result,
    band: data.band_estimate === null ? null : Number(data.band_estimate),
  };
}
