"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/current-user";
import type { PracticeResult } from "@/lib/ielts/practice";
import { type StartedPractice, startPractice, submitPracticeSchema, submitPractice } from "@/lib/ielts/practice-server";

// IELTS Reading ve Listening alıştırmaları (SPEC 9.4).

export async function startPracticeAction(kind: string): Promise<StartedPractice | null> {
  const parsed = z.enum(["reading", "listening"]).safeParse(kind);
  if (!parsed.success) return null;
  const { supabase, userId, now } = await requireUser();
  try {
    const res = await startPractice(supabase, userId, now, parsed.data);
    revalidatePath("/ielts");
    return res;
  } catch {
    return null;
  }
}

export async function submitPracticeAction(input: unknown): Promise<PracticeResult | null> {
  const parsed = submitPracticeSchema.safeParse(input);
  if (!parsed.success) return null;
  const { supabase, userId, now } = await requireUser();
  try {
    const res = await submitPractice(supabase, userId, now, parsed.data);
    revalidatePath("/ielts");
    revalidatePath(`/ielts/${parsed.data.id}`);
    return res;
  } catch {
    return null;
  }
}
