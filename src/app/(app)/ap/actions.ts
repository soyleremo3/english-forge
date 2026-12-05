"use server";

import { revalidatePath } from "next/cache";
import {
  answerSchema,
  cardAnswerSchema,
  finishPractice,
  markRegistered,
  startPractice,
  startPracticeSchema,
  submitAnswer,
  submitCardAnswer,
} from "@/lib/ap/ap-server";
import { type ApMcq, loadApContent } from "@/lib/ap/content";
import { requireUser } from "@/lib/auth/current-user";

// AP bölümü eylemleri (docs/AP_SPEC.md 4, 5, 8). Hata atmaz; başarısızlıkta null döner, ekran mesaj gösterir.

/** İstemciye giden soru: doğrulama ayrıntısı olmadan. */
export type ClientMcq = Omit<ApMcq, "verification" | "source_id">;

function toClient(q: ApMcq): ClientMcq {
  return {
    id: q.id,
    unit: q.unit,
    topic: q.topic,
    objective: q.objective,
    skill: q.skill,
    difficulty: q.difficulty,
    stem: q.stem,
    code: q.code,
    segment: q.segment,
    choices: q.choices,
    choices_code: q.choices_code,
    answer: q.answer,
    explanation_tr: q.explanation_tr,
  };
}

export async function startPracticeAction(
  input: unknown,
): Promise<{ attemptId: number; questions: ClientMcq[] } | null> {
  const parsed = startPracticeSchema.safeParse(input);
  if (!parsed.success) return null;
  const { supabase, userId, now } = await requireUser();
  try {
    const res = await startPractice(supabase, userId, now, parsed.data);
    if (!res) return null;
    const byId = new Map(loadApContent().mcqs.map((q) => [q.id, q]));
    return { attemptId: res.attemptId, questions: res.questionIds.map((id) => toClient(byId.get(id) as ApMcq)) };
  } catch {
    return null;
  }
}

export async function submitAnswerAction(input: unknown): Promise<{ correct: boolean } | null> {
  const parsed = answerSchema.safeParse(input);
  if (!parsed.success) return null;
  const { supabase, userId, now } = await requireUser();
  try {
    return await submitAnswer(supabase, userId, now, parsed.data);
  } catch {
    return null;
  }
}

export async function finishPracticeAction(attemptId: unknown): Promise<{ correct: number; total: number } | null> {
  if (typeof attemptId !== "number" || !Number.isInteger(attemptId) || attemptId <= 0) return null;
  const { supabase, userId, now } = await requireUser();
  try {
    const res = await finishPractice(supabase, userId, now, attemptId);
    revalidatePath("/ap");
    revalidatePath("/");
    return res;
  } catch {
    return null;
  }
}

export async function submitCardAction(input: unknown): Promise<{ counted: boolean } | null> {
  const parsed = cardAnswerSchema.safeParse(input);
  if (!parsed.success) return null;
  const { supabase, userId, now } = await requireUser();
  try {
    return await submitCardAnswer(supabase, userId, now, parsed.data);
  } catch {
    return null;
  }
}

/** "Kaydoldum" (AP_SPEC 8). Form eylemi: Bugün ve /ap'deki kart kalkar. */
export async function markRegisteredAction(): Promise<void> {
  const { supabase, userId, now } = await requireUser();
  await markRegistered(supabase, userId, now);
  revalidatePath("/ap");
  revalidatePath("/");
}
