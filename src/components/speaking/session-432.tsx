"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { TappableText } from "@/components/dictionary/tappable-text";
import { acceptSpeakingNoticeAction, startSpeakingAction } from "@/app/(app)/ielts/speaking/actions";
import { useHydrated } from "@/hooks/use-hydrated";
import type { RecorderClip } from "@/hooks/use-recorder";
import { useSpeechRecognition } from "@/hooks/use-speech-recognition";
import { tr } from "@/i18n/tr";
import type { SpeakingPrompt } from "@/lib/ielts/speaking";
import { ROUNDS_432 } from "@/lib/speaking/limits";
import { RecorderPanel } from "./recorder-panel";
import { SpeakingNotice } from "./speaking-notice";
import { audioTooBig, type LocalClip, resultHref, submitSpeaking } from "./submit";

const t = tr.ielts.s432;
const ts = tr.ielts.speaking;

type Topic = { text: string; origin: "bank" | "own" };

/**
 * 4/3/2 akıcılık egzersizi (SPEC 9.3): aynı konu 4, 3 ve 2 dakikada; üç kayıt. Bitince üç ses tek istekte gönderilir.
 * Yapay zekâ yoksa tarayıcının konuşma tanıması transkript çıkarır.
 */
export function Session432({ aiAvailable, noticeAccepted }: { aiAvailable: boolean; noticeAccepted: boolean }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const speech = useSpeechRecognition();
  const [topic, setTopic] = useState<Topic | null>(null);
  const [mode, setMode] = useState<"bank" | "own">("bank");
  const [started, setStarted] = useState(false);
  const [round, setRound] = useState(0);
  const [clips, setClips] = useState<LocalClip[]>([]);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showNotice, setShowNotice] = useState(false);
  const [accepted, setAccepted] = useState(noticeAccepted);
  const [pending, startTransition] = useTransition();
  const ownRef = useRef<HTMLInputElement>(null);
  const browserTranscript = !aiAvailable && speech.supported;

  const loadBankTopic = () => {
    setError(null);
    startTransition(async () => {
      const res = await startSpeakingAction("speaking_part2", false);
      if (!res || res.prompt.task !== "speaking_part2") {
        setError(ts.prepareFailed);
        return;
      }
      setTopic({ text: res.prompt.card.topic, origin: "bank" });
    });
  };

  const start = () => {
    if (mode === "own") {
      const text = (ownRef.current?.value ?? "").trim();
      if (text.length < 5 || text.length > 200) {
        setError(t.topicInvalid);
        return;
      }
      setTopic({ text, origin: "own" });
    } else if (!topic) {
      return;
    }
    setError(null);
    setStarted(true);
  };

  const onClip = (clip: RecorderClip) => {
    const transcript = browserTranscript ? speech.stop() : null;
    setClips((prev) => {
      const next = [...prev];
      next[round] = { blob: clip.blob, seconds: clip.seconds, url: clip.url, transcript };
      return next;
    });
  };

  const send = (sendAudio: boolean) => {
    if (!topic) return;
    const prompt: SpeakingPrompt = { task: "speaking_432", origin: topic.origin, topic: topic.text };
    if (sendAudio && audioTooBig(clips)) {
      setError(ts.tooBig);
      return;
    }
    setError(null);
    startTransition(async () => {
      if (sendAudio && !accepted) {
        const ok = await acceptSpeakingNoticeAction();
        if (!ok.ok) {
          setError(ts.failed);
          return;
        }
        setAccepted(true);
      }
      setShowNotice(false);
      try {
        const res = await submitSpeaking(prompt, clips, { sendAudio, browserTranscript });
        if (!res.ok) {
          setError(res.error === "audio" ? ts.result.audioInvalid : ts.failed);
          return;
        }
        router.push(resultHref(res));
      } catch {
        setError(ts.failed);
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

  const current = clips[round];

  return (
    <div className="space-y-4">
      {!aiAvailable && (
        <p role="note" className="rounded-xl bg-warning/10 p-3 text-sm" data-testid="browser-transcript-note">
          {hydrated && speech.supported ? ts.browserTranscript.on : ts.browserTranscript.unsupported}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-xl bg-danger/10 p-3 text-sm">
          {error}
        </p>
      )}

      {!started && (
        <section className="space-y-3 rounded-2xl border border-border bg-surface p-4">
          <p>{t.intro}</p>
          <p className="text-sm text-muted">{ts.micNote}</p>
          <fieldset className="flex gap-4 text-sm">
            <label className="flex items-center gap-2">
              <input type="radio" name="topic-mode" checked={mode === "bank"} onChange={() => setMode("bank")} />
              {t.topicBank}
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="topic-mode" checked={mode === "own"} onChange={() => setMode("own")} />
              {t.topicOwn}
            </label>
          </fieldset>
          {mode === "bank" ? (
            <div className="space-y-2">
              {topic?.origin === "bank" && (
                <TappableText as="p" context="speaking" className="font-medium" data-testid="topic-432">
                  {topic.text}
                </TappableText>
              )}
              <button
                type="button"
                onClick={loadBankTopic}
                disabled={pending || !hydrated}
                className="min-h-12 w-full rounded-xl border border-border bg-surface px-4 font-medium hover:bg-surface-hover disabled:opacity-60"
              >
                {topic?.origin === "bank" ? t.newTopic : pending ? ts.preparing : t.topicBank}
              </button>
            </div>
          ) : (
            <label className="block space-y-1 text-sm">
              <span>{t.topicOwnLabel}</span>
              <input
                ref={ownRef}
                type="text"
                lang="en"
                maxLength={200}
                placeholder={t.topicOwnPlaceholder}
                className="min-h-12 w-full rounded-xl border border-border bg-background px-3"
                data-testid="own-topic"
              />
            </label>
          )}
          <button
            type="button"
            onClick={start}
            disabled={!hydrated || (mode === "bank" && topic?.origin !== "bank")}
            className="min-h-12 w-full rounded-xl bg-accent px-4 font-semibold text-white hover:opacity-90 disabled:opacity-60"
          >
            {t.start}
          </button>
        </section>
      )}

      {started && topic && (
        <section className="space-y-3 rounded-2xl border border-border bg-surface p-4">
          <TappableText as="p" context="speaking" className="font-medium">
            {topic.text}
          </TappableText>
          <ol className="flex gap-2 text-xs" aria-label={t.table.round}>
            {ROUNDS_432.map((s, i) => (
              <li
                key={s}
                className={`rounded-full px-2.5 py-1 tabular-nums ${i === round && !done ? "bg-accent text-white" : clips[i] ? "bg-success/15 text-success" : "bg-surface-hover text-muted"}`}
              >
                {t.round(i + 1, s / 60)}
              </li>
            ))}
          </ol>
        </section>
      )}

      {started && !done && (
        <section className="space-y-3 rounded-2xl border border-border bg-surface p-4" data-testid="round-432">
          <h2 className="font-semibold">{t.round(round + 1, ROUNDS_432[round]! / 60)}</h2>
          {current ? (
            <div className="space-y-3">
              <audio controls src={current.url} className="w-full">
                <track kind="captions" />
              </audio>
              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={() => setClips((prev) => prev.slice(0, round))}
                  className="min-h-12 flex-1 rounded-xl border border-border bg-surface px-4 font-medium hover:bg-surface-hover"
                >
                  {ts.again}
                </button>
                <button
                  type="button"
                  onClick={() => (round < 2 ? setRound(round + 1) : setDone(true))}
                  className="min-h-12 flex-1 rounded-xl bg-accent px-4 font-semibold text-white hover:opacity-90"
                >
                  {round < 2 ? t.nextRound : ts.finish}
                </button>
              </div>
            </div>
          ) : (
            <RecorderPanel
              key={round}
              limitSeconds={ROUNDS_432[round]!}
              onClip={onClip}
              onStart={browserTranscript ? speech.start : undefined}
            />
          )}
        </section>
      )}

      {done && (
        <section className="space-y-3 rounded-2xl border border-border bg-surface p-4" data-testid="speaking-review">
          <h2 className="font-semibold">{ts.reviewTitle}</h2>
          <ol className="space-y-3">
            {clips.map((c, i) => (
              <li key={c.url} className="space-y-1">
                <p className="text-sm font-medium tabular-nums">
                  {t.round(i + 1, ROUNDS_432[i]! / 60)} · {ts.seconds(c.seconds)}
                </p>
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
              {pending ? (aiAvailable ? ts.sending : ts.saving) : aiAvailable ? ts.submit : ts.submitNoAi}
            </button>
          )}
        </section>
      )}
    </div>
  );
}
