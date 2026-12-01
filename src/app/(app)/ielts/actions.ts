"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/current-user";
import {
  type FeedbackStatus,
  type GeneratedPrompt,
  generateWritingPrompt,
  ieltsGoalSchema,
  requestIeltsFeedback,
  type SaveAttemptResult,
  saveAttemptInputSchema,
  saveIeltsAttempt,
  saveIeltsGoal,
} from "@/lib/ielts/ielts-server";
import { writingKindSchema } from "@/lib/ielts/tasks";

// IELTS Writing (SPEC 9.1): konu, kayıt, geri bildirim ve sınav hedefi.

/** Yeni konu: Task 1 verisi (yapay zekâ ya da banka) ya da Task 2 konusu (banka ya da istenirse yapay zekâ). */
export async function startWritingAction(kind: string, useAi: boolean): Promise<GeneratedPrompt | null> {
  const parsedKind = writingKindSchema.safeParse(kind);
  if (!parsedKind.success) return null;
  const { supabase, userId, now } = await requireUser();
  try {
    return await generateWritingPrompt(supabase, userId, now, parsedKind.data, useAi === true);
  } catch {
    return null;
  }
}

export type SaveAttemptActionResult = ({ ok: true } & SaveAttemptResult) | { ok: false; error: "invalid" | "failed" };

/** Denemeyi kaydeder (her durumda), ardından geri bildirimi tek istekle alır. */
export async function saveAttemptAction(input: unknown): Promise<SaveAttemptActionResult> {
  const parsed = saveAttemptInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const { supabase, userId, now } = await requireUser();
  try {
    const result = await saveIeltsAttempt(supabase, userId, now, parsed.data);
    revalidatePath("/ielts");
    return { ok: true, ...result };
  } catch {
    return { ok: false, error: "failed" };
  }
}

/** Kaydedilmiş deneme için sonradan geri bildirim (kota yokken kaydedilenler). */
export async function requestIeltsFeedbackAction(id: string): Promise<FeedbackStatus> {
  if (!z.uuid().safeParse(id).success) return { ok: false, reason: "unavailable" };
  const { supabase, userId, now } = await requireUser();
  try {
    const res = await requestIeltsFeedback(supabase, userId, now, id);
    revalidatePath(`/ielts/${id}`);
    revalidatePath("/ielts");
    return res;
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

/** Sınav tarihi ve hedef band (boş = belirlenmedi). */
export async function saveIeltsGoalAction(formData: FormData): Promise<{ ok: boolean }> {
  const date = String(formData.get("date") ?? "").trim();
  const band = String(formData.get("band") ?? "").trim();
  const parsed = ieltsGoalSchema.safeParse({ date: date === "" ? null : date, band: band === "" ? null : Number(band) });
  if (!parsed.success) return { ok: false };
  const { supabase, userId } = await requireUser();
  try {
    await saveIeltsGoal(supabase, userId, parsed.data);
    revalidatePath("/ielts");
    revalidatePath("/me");
    return { ok: true };
  } catch {
    return { ok: false };
  }
}
