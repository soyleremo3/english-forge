"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { TappableText } from "@/components/dictionary/tappable-text";
import { acceptSpeakingNoticeAction, startSpeakingAction } from "@/app/(app)/ielts/speaking/actions";
import { useHydrated } from "@/hooks/use-hydrated";
import type { RecorderClip } from "@/hooks/use-recorder";
import { useSpeechRecognition } from "@/hooks/use-speech-recognition";
import { tr } from "@/i18n/tr";
import { type PartPrompt, promptQuestions } from "@/lib/ielts/speaking";
import { formatClock, type SpeakingPart } from "@/lib/ielts/tasks";
import { CLIP_COUNT, CLIP_LIMIT_SECONDS, NOTES_MAX, PART2_PREP_SECONDS } from "@/lib/speaking/limits";
import { RecorderPanel } from "./recorder-panel";
import { SpeakingNotice } from "./speaking-notice";
import { audioTooBig, type LocalClip, resultHref, submitSpeaking } from "./submit";

const t = tr.ielts.speaking;

type Phase = "start" | "prep" | "record" | "review";

/**
 * Speaking Part 1/2/3 akışı (SPEC 9.2): konu → (Part 2: 1 dk hazırlık + notlar) → soru başına kayıt → kayıtları dinle →
 * gönder. Yapay zekâ yoksa kayıt sırasında tarayıcının konuşma tanıması çalışır (yalnızca transkript).
 */
export function SpeakingSession({
  part,
  aiAvailable,
  noticeAccepted,
  fromAttemptId,
}: {
  part: SpeakingPart;
  aiAvailable: boolean;
  noticeAccepted: boolean;
  fromAttemptId?: string;
}) {
  const router = useRouter();
  const hydrated = useHydrated();
  const speech = useSpeechRecognition();
  const [phase, setPhase] = useState<Phase>("start");
  const [prompt, setPrompt] = useState<PartPrompt | null>(null);
  const [fallback, setFallback] = useState(false);
  const [clips, setClips] = useState<LocalClip[]>([]);
  const [index, setIndex] = useState(0);
  const [autoStopped, setAutoStopped] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showNotice, setShowNotice] = useState(false);
  const [accepted, setAccepted] = useState(noticeAccepted);
  const [pending, startTransition] = useTransition();
  const notesRef = useRef<HTMLTextAreaElement>(null);
  const browserTranscript = !aiAvailable && speech.supported;

  const begin = (useAi: boolean) => {
    setError(null);
    startTransition(async () => {
      const res = await startSpeakingAction(part, useAi, fromAttemptId);
      if (!res) {
        setError(t.prepareFailed);
        return;
      }
      setPrompt(res.prompt);
      setFallback(res.aiFallback);
      setClips([]);
      setIndex(0);
      setPhase(part === "speaking_part2" ? "prep" : "record");
    });
  };

  const onClip = (clip: RecorderClip) => {
    const transcript = browserTranscript ? speech.stop() : null;
    setAutoStopped(clip.autoStopped);
    setClips((prev) => {
      const next = [...prev];
      next[index] = { blob: clip.blob, seconds: clip.seconds, url: clip.url, transcript };
      return next;
    });
  };

  const send = (sendAudio: boolean) => {
    if (!prompt) return;
    const finalPrompt: PartPrompt =
      prompt.task === "speaking_part2" ? { ...prompt, notes: (notesRef.current?.value ?? "").slice(0, NOTES_MAX) } : prompt;
    if (sendAudio && audioTooBig(clips)) {
      setError(t.tooBig);
      return;
    }
    setError(null);
    startTransition(async () => {
      if (sendAudio && !accepted) {
        const ok = await acceptSpeakingNoticeAction();
        if (!ok.ok) {
          setError(t.failed);
          return;
        }
        setAccepted(true);
      }
      setShowNotice(false);
      try {
        const res = await submitSpeaking(finalPrompt, clips, { sendAudio, browserTranscript });
        if (!res.ok) {
          setError(res.error === "audio" ? t.result.audioInvalid : t.failed);
          return;
        }
        router.push(resultHref(res));
      } catch {
        setError(t.failed);
      }
    });
  };

  const submit = () => {
    if (aiAvailable && !accepted) {
      setShowNotice(true);
      return;
    }
    send(aiAvailable);
  };

  const questions = prompt ? promptQuestions(prompt) : [];
  const total = CLIP_COUNT[part];
  const current = clips[index];

  return (
    <div className="space-y-4">
      {!aiAvailable && (
        <p role="note" className="rounded-xl bg-warning/10 p-3 text-sm" data-testid="browser-transcript-note">
          {hydrated && speech.supported ? t.browserTranscript.on : t.browserTranscript.unsupported}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-xl bg-danger/10 p-3 text-sm">
          {error}
        </p>
      )}

      {phase === "start" && (
        <section className="space-y-3 rounded-2xl border border-border bg-surface p-4">
          <p>{t.partIntro[part]}</p>
          <p className="text-sm text-muted">{t.micNote}</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => begin(false)}
              disabled={pending || !hydrated}
              className="min-h-12 flex-1 rounded-xl bg-accent px-4 font-semibold text-white hover:opacity-90 disabled:opacity-60"
            >
              {pending ? t.preparing : t.startBank}
            </button>
            {aiAvailable && !(part === "speaking_part3" && fromAttemptId) && (
              <button
                type="button"
                onClick={() => begin(true)}
                disabled={pending || !hydrated}
                className="min-h-12 flex-1 rounded-xl border border-border bg-surface px-4 font-medium hover:bg-surface-hover disabled:opacity-60"
              >
                {t.startAi}
              </button>
            )}
          </div>
        </section>
      )}

      {prompt && phase !== "start" && (
        <section className="space-y-3 rounded-2xl border border-border bg-surface p-4" data-testid="speaking-prompt">
          <p className="text-xs text-muted">
            {prompt.origin === "ai" ? t.fromAi : t.fromBank}
            {fallback && <span className="text-warning"> · {t.aiFallback}</span>}
          </p>
          {prompt.task === "speaking_part1" && (
            <TappableText as="h2" context="speaking" className="font-semibold">
              {prompt.topic}
            </TappableText>
          )}
          {prompt.task !== "speaking_part1" && (
            <TappableText as="div" context="speaking" className="space-y-1">
              <h2 className="text-sm font-semibold text-muted">{t.card}</h2>
              <p className="font-medium">{prompt.card.topic}</p>
              {prompt.task === "speaking_part2" && (
                <>
                  <p className="text-sm text-muted">{t.youShouldSay}</p>
                  <ul className="list-disc space-y-0.5 pl-5 text-sm">
                    {prompt.card.points.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                </>
              )}
            </TappableText>
          )}
        </section>
      )}

      {phase === "prep" && <PrepTimer onDone={() => setPhase("record")} />}
      {/* Tek not alanı: hazırlıkta yazılır, konuşurken de görünür kalır (kontrolsüz; SPEC 9.2). */}
      {phase !== "start" && prompt?.task === "speaking_part2" && (
        <label className="block space-y-1 text-sm">
          <span>{t.notes}</span>
          <textarea
            ref={notesRef}
            defaultValue=""
            maxLength={NOTES_MAX}
            rows={phase === "prep" ? 5 : 3}
            placeholder={t.notesPlaceholder}
            className="w-full rounded-xl border border-border bg-background p-3"
            data-testid="part2-notes"
          />
        </label>
      )}

      {phase === "record" && prompt && (
        <section className="space-y-3 rounded-2xl border border-border bg-surface p-4" data-testid="speaking-record">
          {part !== "speaking_part2" && (
            <>
              <p className="text-xs text-muted tabular-nums">{t.question(index + 1, total)}</p>
              <TappableText as="p" context="speaking" className="text-lg font-medium" data-testid="speaking-question">
                {questions[index]}
              </TappableText>
            </>
          )}
          {current ? (
            <div className="space-y-3">
              {autoStopped && (
                <p role="status" className="text-sm text-warning" data-testid="auto-stopped">
                  {t.autoStopped}
                </p>
              )}
              <audio controls src={current.url} className="w-full" data-testid="clip-audio">
                <track kind="captions" />
              </audio>
              {current.transcript && (
                <TappableText as="p" context="speaking" className="text-sm text-muted">
                  {current.transcript}
                </TappableText>
              )}
              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={() => {
                    setClips((prev) => prev.slice(0, index));
                    setAutoStopped(false);
                  }}
                  className="min-h-12 flex-1 rounded-xl border border-border bg-surface px-4 font-medium hover:bg-surface-hover"
                >
                  {t.again}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAutoStopped(false);
                    if (index + 1 < total) setIndex(index + 1);
                    else setPhase("review");
                  }}
                  className="min-h-12 flex-1 rounded-xl bg-accent px-4 font-semibold text-white hover:opacity-90"
                >
                  {index + 1 < total ? t.next : t.finish}
                </button>
              </div>
            </div>
          ) : (
            <>
              <RecorderPanel
                key={index}
                limitSeconds={CLIP_LIMIT_SECONDS[part]}
                onClip={onClip}
                onStart={browserTranscript ? speech.start : undefined}
              />
              {browserTranscript && speech.live && (
                <p className="text-sm text-muted" lang="en" aria-live="polite">
                  <span className="font-medium">{t.browserTranscript.live}: </span>
                  {speech.live}
                </p>
              )}
            </>
          )}
        </section>
      )}

      {phase === "review" && prompt && (
        <section className="space-y-3 rounded-2xl border border-border bg-surface p-4" data-testid="speaking-review">
          <h2 className="font-semibold">{t.reviewTitle}</h2>
          <p className="text-sm text-muted">{t.reviewHint}</p>
          <ol className="space-y-3">
            {clips.map((c, i) => (
              <li key={c.url} className="space-y-1">
                <TappableText as="p" context="speaking" className="text-sm font-medium">
                  {questions[i]} <span className="text-muted tabular-nums">· {t.seconds(c.seconds)}</span>
                </TappableText>
                <audio controls src={c.url} className="w-full">
                  <track kind="captions" />
                </audio>
              </li>
            ))}
          </ol>
          {showNotice ? (
            <SpeakingNotice onAccept={() => send(true)} onDecline={() => send(false)} pending={pending} />
          ) : (
            <button
              type="button"
              onClick={submit}
              disabled={pending}
              className="min-h-12 w-full rounded-xl bg-accent px-4 font-semibold text-white hover:opacity-90 disabled:opacity-60"
              data-testid="speaking-submit"
            >
              {pending ? (aiAvailable ? t.sending : t.saving) : aiAvailable ? t.submit : t.submitNoAi}
            </button>
          )}
        </section>
      )}
    </div>
  );
}

/** Part 2 hazırlığı: 1 dakika geri sayım. Süre dolunca (ya da "Hazırım") konuşmaya geçer. */
function PrepTimer({ onDone }: { onDone: () => void }) {
  const [left, setLeft] = useState(PART2_PREP_SECONDS);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    const started = Date.now();
    const id = setInterval(() => {
      const remaining = PART2_PREP_SECONDS - Math.floor((Date.now() - started) / 1000);
      if (remaining <= 0) {
        clearInterval(id);
        done.current();
        return;
      }
      setLeft(remaining);
    }, 250);
    return () => clearInterval(id);
  }, []);
  return (
    <section className="space-y-3 rounded-2xl border border-border bg-surface p-4" data-testid="part2-prep">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">{t.prep}</h2>
        <p className="tabular-nums">
          <span className="text-xs text-muted">{t.prepLeft} </span>
          <span className="text-xl font-semibold" data-testid="prep-left">
            {formatClock(left)}
          </span>
        </p>
      </div>
      <button
        type="button"
        onClick={onDone}
        className="min-h-12 w-full rounded-xl border border-border bg-surface px-4 font-medium hover:bg-surface-hover"
      >
        {t.skipPrep}
      </button>
    </section>
  );
}
