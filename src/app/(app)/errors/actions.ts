"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/current-user";
import { practiceAnswerSchema, practiceQuestionSchema } from "@/lib/error-practice";
import {
  type StartPracticeResult,
  type SubmitPracticeResult,
  startErrorPractice,
  submitErrorPractice,
} from "@/lib/error-practice-server";

/** Alıştırmayı üretir (yapay zekâ açıksa TEK istek; kapalıysa kendi hatalı cümlelerin). SPEC 7.4. */
export async function startErrorPracticeAction(): Promise<StartPracticeResult | { status: "error" }> {
  const { supabase, userId, now } = await requireUser();
  try {
    return await startErrorPractice(supabase, userId, now);
  } catch {
    return { status: "error" };
  }
}

const submitSchema = z.object({
  source: z.enum(["ai", "own"]),
  questions: z.array(practiceQuestionSchema).min(1).max(12),
  answers: z.array(practiceAnswerSchema).max(12),
});

export async function submitErrorPracticeAction(
  input: z.input<typeof submitSchema>,
): Promise<{ ok: true; result: SubmitPracticeResult } | { ok: false }> {
  const parsed = submitSchema.safeParse(input);
  if (!parsed.success) return { ok: false };
  const { supabase, userId, now } = await requireUser();
  try {
    const result = await submitErrorPractice(supabase, userId, now, parsed.data);
    revalidatePath("/");
    return { ok: true, result };
  } catch {
    return { ok: false };
  }
}
