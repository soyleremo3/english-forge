"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/current-user";
import {
  acceptSpeakingNotice,
  type EvalStatus,
  evaluateSpeaking,
  type GeneratedSpeakingPrompt,
  generateSpeakingPrompt,
  readAudioFiles,
  type SaveSpeakingResult,
  saveSpeakingAttempt,
  saveSpeakingInputSchema,
} from "@/lib/ielts/speaking-server";
import { speakingPartSchema } from "@/lib/ielts/tasks";

// IELTS Speaking ve 4/3/2 (SPEC 9.2, 9.3): konu, bilgi notu onayı, kayıt + tek istekli değerlendirme.
// Ses dosyaları FormData ile gelir, yalnızca değerlendirme isteğinde bellekte kullanılır, sunucuya kaydedilmez.

export async function startSpeakingAction(
  part: string,
  useAi: boolean,
  fromAttemptId?: string,
): Promise<GeneratedSpeakingPrompt | null> {
  const parsed = speakingPartSchema.safeParse(part);
  if (!parsed.success) return null;
  const from = fromAttemptId && z.uuid().safeParse(fromAttemptId).success ? fromAttemptId : undefined;
  const { supabase, userId, now } = await requireUser();
  try {
    return await generateSpeakingPrompt(supabase, userId, now, parsed.data, useAi === true, from);
  } catch {
    return null;
  }
}

/** Bilgi notunun onayı (bir kez; SPEC 9.2). */
export async function acceptSpeakingNoticeAction(): Promise<{ ok: boolean }> {
  const { supabase, userId, now } = await requireUser();
  try {
    await acceptSpeakingNotice(supabase, userId, now);
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

function audioFrom(formData: FormData): File[] {
  return formData.getAll("audio").filter((v): v is File => typeof v === "object" && v !== null && "arrayBuffer" in v);
}

export type SubmitSpeakingResult = ({ ok: true } & SaveSpeakingResult) | { ok: false; error: "invalid" | "audio" | "failed" };

/**
 * Denemeyi kaydeder (her durumda) ve ses verildiyse tek istekle değerlendirir.
 * FormData: `meta` (JSON: prompt, clips, transcriptSource) + sırayla `audio` dosyaları (isteğe bağlı).
 */
export async function submitSpeakingAction(formData: FormData): Promise<SubmitSpeakingResult> {
  let meta: unknown;
  try {
    meta = JSON.parse(String(formData.get("meta") ?? ""));
  } catch {
    return { ok: false, error: "invalid" };
  }
  const parsed = saveSpeakingInputSchema.safeParse(meta);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const files = audioFrom(formData);
  let audio = null;
  if (files.length > 0) {
    audio = await readAudioFiles(files);
    if (!audio || audio.length !== parsed.data.clips.length) return { ok: false, error: "audio" };
  }
  const { supabase, userId, now } = await requireUser();
  try {
    const result = await saveSpeakingAttempt(supabase, userId, now, parsed.data, audio);
    revalidatePath("/ielts");
    revalidatePath("/");
    return { ok: true, ...result };
  } catch {
    return { ok: false, error: "failed" };
  }
}

/** Kaydedilmiş denemenin sonradan değerlendirilmesi: ses bu cihazdaki kopyadan gelir. FormData: `id` + `audio`. */
export async function requestSpeakingEvalAction(formData: FormData): Promise<EvalStatus> {
  const id = String(formData.get("id") ?? "");
  if (!z.uuid().safeParse(id).success) return { ok: false, reason: "unavailable" };
  const audio = await readAudioFiles(audioFrom(formData));
  if (!audio || audio.length === 0) return { ok: false, reason: "audio" };
  const { supabase, userId, now } = await requireUser();
  try {
    const res = await evaluateSpeaking(supabase, userId, now, id, audio);
    revalidatePath(`/ielts/${id}`);
    revalidatePath("/ielts");
    return res;
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}
