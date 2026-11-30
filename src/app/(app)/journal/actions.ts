"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/current-user";
import { parseJournalForm } from "@/lib/journal";
import {
  type FeedbackStatus,
  requestJournalFeedback,
  type SaveJournalResult,
  saveJournalEntry,
  suggestJournalTopic,
  type TopicResult,
} from "@/lib/journal-server";

export type SaveJournalActionResult = ({ ok: true } & SaveJournalResult) | { ok: false; error: "invalid" | "failed" };

/** Yazıyı kaydeder; "Yapay zekâya gönder" açıksa geri bildirim aynı istekte alınır (SPEC 7.3). */
export async function saveJournalAction(formData: FormData): Promise<SaveJournalActionResult> {
  const parsed = parseJournalForm(formData);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const { supabase, userId, now } = await requireUser();
  try {
    const result = await saveJournalEntry(supabase, userId, now, parsed.data);
    revalidatePath("/journal");
    return { ok: true, ...result };
  } catch {
    return { ok: false, error: "failed" };
  }
}

/** Kaydedilmiş (gönderilmemiş) yazı için sonradan geri bildirim. */
export async function requestJournalFeedbackAction(id: number): Promise<FeedbackStatus> {
  if (!z.number().int().positive().safeParse(id).success) return { ok: false, reason: "unavailable" };
  const { supabase, userId, now } = await requireUser();
  try {
    const res = await requestJournalFeedback(supabase, userId, now, id);
    revalidatePath(`/journal/${id}`);
    revalidatePath("/journal");
    return res;
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

const recentSchema = z.array(z.string().max(300)).max(20);

/** "Konu öner": yapay zekâ açıksa ondan, değilse hazır listeden. */
export async function suggestTopicAction(recent: string[]): Promise<TopicResult | null> {
  const parsed = recentSchema.safeParse(recent);
  const { supabase, userId, now } = await requireUser();
  try {
    return await suggestJournalTopic(supabase, userId, now, parsed.success ? parsed.data : []);
  } catch {
    return null;
  }
}
