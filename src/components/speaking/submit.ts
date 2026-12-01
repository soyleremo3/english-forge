"use client";

import { submitSpeakingAction, type SubmitSpeakingResult } from "@/app/(app)/ielts/speaking/actions";
import type { SpeakingPrompt } from "@/lib/ielts/speaking";
import { audioExtension, MAX_AUDIO_REQUEST_BYTES } from "@/lib/speaking/audio-format";
import { saveAttemptAudio } from "@/lib/speaking/local-audio";

// Speaking ve 4/3/2 gönderimi (SPEC 9.2, 9.3): deneme + (isteğe bağlı) ses tek server action'da. Ses kaydedildikten
// sonra bu cihazda (IndexedDB) saklanır; sunucuya yazılmaz.

export type LocalClip = { blob: Blob; seconds: number; url: string; transcript: string | null };

export function totalBytes(clips: readonly LocalClip[]): number {
  return clips.reduce((a, c) => a + c.blob.size, 0);
}

export function audioTooBig(clips: readonly LocalClip[]): boolean {
  return totalBytes(clips) > MAX_AUDIO_REQUEST_BYTES;
}

export function audioFormData(clips: readonly { blob: Blob }[], form = new FormData()): FormData {
  clips.forEach((c, i) => form.append("audio", new File([c.blob], `clip-${i + 1}.${audioExtension(c.blob.type)}`, { type: c.blob.type })));
  return form;
}

export async function submitSpeaking(
  prompt: SpeakingPrompt,
  clips: readonly LocalClip[],
  options: { sendAudio: boolean; browserTranscript: boolean },
): Promise<SubmitSpeakingResult> {
  const form = new FormData();
  const hasTranscript = options.browserTranscript && clips.some((c) => (c.transcript ?? "").trim() !== "");
  form.set(
    "meta",
    JSON.stringify({
      prompt,
      clips: clips.map((c) => ({ seconds: c.seconds, transcript: hasTranscript ? (c.transcript ?? "").slice(0, 4000) : null })),
      transcriptSource: hasTranscript ? "browser" : "none",
    }),
  );
  if (options.sendAudio) audioFormData(clips, form);
  const res = await submitSpeakingAction(form);
  if (res.ok) await saveAttemptAudio(res.id, clips.map((c) => c.blob));
  return res;
}

/** Sonuç sayfası adresi: XP, değerlendirme durumu, gün tamamlandı mı. */
export function resultHref(res: Extract<SubmitSpeakingResult, { ok: true }>): string {
  const q = new URLSearchParams({ xp: String(res.xpGained) });
  if (res.evaluation && !res.evaluation.ok) q.set("ai", res.evaluation.reason);
  if (res.dayJustCompleted) q.set("dayDone", "1");
  return `/ielts/${res.id}?${q.toString()}`;
}
