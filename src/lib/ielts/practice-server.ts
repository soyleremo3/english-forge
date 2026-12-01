import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { runAiTask } from "@/lib/ai-task";
import {
  ieltsListeningSchema,
  ieltsListeningSystem,
  ieltsPracticePrompt,
  ieltsReadingSchema,
  ieltsReadingSystem,
  mockListening,
  mockReading,
} from "@/lib/prompts/ielts-practice";
import { loadSettings } from "@/lib/study-days";
import type { Database } from "@/lib/supabase/database.types";
import type { JsonValue } from "@/lib/supabase/json";
import { getStudyDate } from "@/lib/time";
import {
  gradeListening,
  gradeReading,
  type PracticePrompt,
  practicePromptSchema,
  type PracticeResult,
  practiceResultSchema,
  type PublicListening,
  type PublicReading,
  publicListening,
  publicReading,
  validListening,
  validReading,
} from "./practice";
import { bankListening, bankReading } from "./practice-bank";
import { IELTS_MAX_DURATION_SECONDS, type PracticeKind } from "./tasks";

// IELTS Reading ve Listening alıştırmaları (SPEC 9.4). Üretimde deneme satırı açılır (konu + cevaplar sunucuda),
// istemciye cevapsız sürüm gider; gönderilen cevapları kod kontrol eder. Band verilmez, puan gösterilir.

type Db = SupabaseClient<Database>;

function fail(what: string, detail: string): never {
  throw new Error(`${what}: ${detail}`);
}

async function recentTitles(supabase: Db, userId: string, kind: PracticeKind): Promise<string[]> {
  const { data, error } = await supabase
    .from("ielts_attempts")
    .select("prompt")
    .eq("user_id", userId)
    .eq("kind", kind)
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) fail("Denemeler okunamadı", error.message);
  return data.flatMap((r) => {
    const p = practicePromptSchema.safeParse(r.prompt);
    return p.success ? [p.data.set.title] : [];
  });
}

export type StartedPractice =
  | { id: string; kind: "reading"; origin: "ai" | "bank"; aiFallback: boolean; content: PublicReading }
  | { id: string; kind: "listening"; origin: "ai" | "bank"; aiFallback: boolean; content: PublicListening };

/**
 * Yeni alıştırma: yapay zekâ açıksa üretilir (geçersizse bir kez daha), olmazsa yerel banka. Deneme satırı açılır.
 */
export async function startPractice(supabase: Db, userId: string, now: Date, kind: PracticeKind): Promise<StartedPractice> {
  const settings = await loadSettings(supabase, userId);
  const recent = await recentTitles(supabase, userId, kind);
  const input = { avoid: recent.slice(0, 10) };
  let prompt: PracticePrompt | null = null;
  let aiTried = false;

  if (settings.ai_enabled) {
    aiTried = true;
    for (let attempt = 0; attempt < 2 && !prompt; attempt++) {
      if (kind === "reading") {
        const r = await runAiTask({
          supabase,
          userId,
          now,
          aiEnabled: true,
          feature: "ielts_reading",
          schema: ieltsReadingSchema,
          system: ieltsReadingSystem(settings.cefr),
          prompt: ieltsPracticePrompt(input),
          timeoutMs: 45_000,
          mock: mockReading,
        });
        if (!r.ok) break;
        if (validReading(r.data)) prompt = { task: "reading", origin: "ai", set: r.data };
      } else {
        const r = await runAiTask({
          supabase,
          userId,
          now,
          aiEnabled: true,
          feature: "ielts_listening",
          schema: ieltsListeningSchema,
          system: ieltsListeningSystem(settings.cefr),
          prompt: ieltsPracticePrompt(input),
          timeoutMs: 45_000,
          mock: mockListening,
        });
        if (!r.ok) break;
        if (validListening(r.data)) prompt = { task: "listening", origin: "ai", set: r.data };
      }
    }
  }
  if (!prompt) {
    prompt =
      kind === "reading"
        ? { task: "reading", origin: "bank", set: bankReading(recent) }
        : { task: "listening", origin: "bank", set: bankListening(recent) };
  }

  const { data, error } = await supabase
    .from("ielts_attempts")
    .insert({
      user_id: userId,
      kind,
      study_date: getStudyDate(now),
      prompt: prompt as unknown as JsonValue,
      created_at: now.toISOString(),
      updated_at: now.toISOString(),
    })
    .select("id")
    .single();
  if (error) fail("Alıştırma kaydedilemedi", error.message);

  const aiFallback = aiTried && prompt.origin === "bank";
  return prompt.task === "reading"
    ? { id: data.id, kind: "reading", origin: prompt.origin, aiFallback, content: publicReading(prompt.set) }
    : { id: data.id, kind: "listening", origin: prompt.origin, aiFallback, content: publicListening(prompt.set) };
}

export const submitPracticeSchema = z.object({
  id: z.uuid(),
  answers: z.array(z.string().max(100)).max(20),
  elapsedSeconds: z.number().int().min(0).max(IELTS_MAX_DURATION_SECONDS),
});

/** Cevapları kodla kontrol eder ve kaydeder. Bir kez kaydedilir; ikinci gönderim ilk sonucu değiştirmez. */
export async function submitPractice(
  supabase: Db,
  userId: string,
  now: Date,
  input: z.infer<typeof submitPracticeSchema>,
): Promise<PracticeResult> {
  const attempt = await getPracticeAttempt(supabase, userId, input.id);
  if (!attempt) fail("Alıştırma bulunamadı", input.id);
  if (attempt.result) return attempt.result;
  const result =
    attempt.prompt.task === "reading" ? gradeReading(attempt.prompt.set, input.answers) : gradeListening(attempt.prompt.set, input.answers);
  const { error } = await supabase
    .from("ielts_attempts")
    .update({
      feedback: result as unknown as JsonValue,
      duration_seconds: input.elapsedSeconds,
      updated_at: now.toISOString(),
    })
    .eq("user_id", userId)
    .eq("id", input.id)
    .is("feedback", null);
  if (error) fail("Cevaplar kaydedilemedi", error.message);
  return result;
}

export type PracticeAttempt = {
  id: string;
  kind: PracticeKind;
  prompt: PracticePrompt;
  result: PracticeResult | null;
  studyDate: string;
  durationSeconds: number;
};

export async function getPracticeAttempt(supabase: Db, userId: string, id: string): Promise<PracticeAttempt | null> {
  const { data, error } = await supabase
    .from("ielts_attempts")
    .select("id, kind, prompt, feedback, study_date, duration_seconds")
    .eq("user_id", userId)
    .eq("id", id)
    .maybeSingle();
  if (error) fail("Alıştırma okunamadı", error.message);
  if (!data) return null;
  const prompt = practicePromptSchema.safeParse(data.prompt);
  if (!prompt.success || prompt.data.task !== data.kind) return null;
  const result = practiceResultSchema.safeParse(data.feedback);
  return {
    id: data.id,
    kind: prompt.data.task,
    prompt: prompt.data,
    result: result.success ? result.data : null,
    studyDate: data.study_date,
    durationSeconds: data.duration_seconds,
  };
}
