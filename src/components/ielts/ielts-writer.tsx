"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { TappableText } from "@/components/dictionary/tappable-text";
import { saveAttemptAction, startWritingAction } from "@/app/(app)/ielts/actions";
import { useHydrated } from "@/hooks/use-hydrated";
import { useVisualViewportTop } from "@/hooks/use-visual-viewport-top";
import { tr } from "@/i18n/tr";
import { draftKey, type IeltsDraft, type IeltsPrompt, parseDraft } from "@/lib/ielts/prompt";
import {
  formatClock,
  IELTS_MAX_DURATION_SECONDS,
  IELTS_RESPONSE_MAX,
  overtimeMinutes,
  overtimeSeconds,
  remainingSeconds,
  timeLimitSeconds,
  WRITING_TASKS,
  type WritingKind,
} from "@/lib/ielts/tasks";
import { countWords } from "@/lib/text/word-count";
import { Task1Chart } from "./task1-chart";

const t = tr.ielts.write;

/** Taslak kaydı aralığı (ms) ve yazarken bekleme (ms). */
const DRAFT_INTERVAL_MS = 5_000;
const DRAFT_DEBOUNCE_MS = 1_000;

function readDraft(kind: WritingKind): IeltsDraft | null {
  try {
    return parseDraft(localStorage.getItem(draftKey(kind)), kind);
  } catch {
    return null;
  }
}

function writeDraft(kind: WritingKind, draft: IeltsDraft | null) {
  try {
    if (draft) localStorage.setItem(draftKey(kind), JSON.stringify(draft));
    else localStorage.removeItem(draftKey(kind));
  } catch {
    // Depolama kapalı (gizli sekme): taslak yalnızca sayfa açıkken durur.
  }
}

type Phase = { name: "loading" } | { name: "start" } | { name: "writing"; prompt: IeltsPrompt; restoredText: string };

/**
 * IELTS yazma ekranı (SPEC 9.1). Süre dolunca yazma kilitlenmez, "Süre aşıldı +X dk" görünür.
 * Süre yalnızca sayfa görünürken ilerler. Taslak (konu, metin, süre) birkaç saniyede bir ve sayfa gizlenince saklanır.
 * Yazı alanı kontrolsüzdür (ref). Üstteki zamanlayıcı + sayaç çubuğu klavye açıkken de görünür kalır.
 */
export function IeltsWriter({ kind, aiEnabled }: { kind: WritingKind; aiEnabled: boolean }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const vvTop = useVisualViewportTop();
  const [phase, setPhase] = useState<Phase>({ name: "loading" });
  const [elapsed, setElapsed] = useState(0);
  const [words, setWords] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [preparing, startPreparing] = useTransition();
  const [saving, startSaving] = useTransition();
  const textRef = useRef<HTMLTextAreaElement>(null);
  const elapsedRef = useRef(0);
  const promptRef = useRef<IeltsPrompt | null>(null);
  const debounce = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const limit = timeLimitSeconds(kind);
  const { minWords } = WRITING_TASKS[kind];

  const persist = useCallback(() => {
    const prompt = promptRef.current;
    if (!prompt) return;
    writeDraft(kind, {
      prompt,
      text: (textRef.current?.value ?? "").slice(0, IELTS_RESPONSE_MAX),
      elapsedSeconds: Math.min(IELTS_MAX_DURATION_SECONDS, Math.floor(elapsedRef.current)),
      savedAt: new Date().toISOString(),
    });
  }, [kind]);

  // Açılış: taslak varsa aynı konu, metin ve süreyle devam. localStorage dış sistem, efektten hemen sonra okunur
  // (requestAnimationFrame değil: arka planda/öykünmede kare gelmeyebilir ve ekran "Yükleniyor"da kalır).
  useEffect(() => {
    const timer = setTimeout(() => {
      const draft = readDraft(kind);
      if (draft) {
        promptRef.current = draft.prompt;
        elapsedRef.current = draft.elapsedSeconds;
        setElapsed(draft.elapsedSeconds);
        setPhase({ name: "writing", prompt: draft.prompt, restoredText: draft.text });
      } else {
        setPhase({ name: "start" });
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [kind]);

  const writing = phase.name === "writing";

  // Yazma alanına kayıtlı metni bir kez yerleştir.
  const restoredText = writing ? phase.restoredText : "";
  useEffect(() => {
    if (!writing || !textRef.current) return;
    if (textRef.current.value === "") textRef.current.value = restoredText;
    setWords(countWords(textRef.current.value));
  }, [writing, restoredText]);

  // Zamanlayıcı: yalnızca sayfa görünürken saniye ekler. Taslak her 5 sn'de bir saklanır.
  useEffect(() => {
    if (!writing) return;
    let last = Date.now();
    const tick = setInterval(() => {
      const nowMs = Date.now();
      const delta = (nowMs - last) / 1000;
      last = nowMs;
      // Arka planda zamanlayıcı yavaşlar/durur; uzun boşluklar sayılmaz (sayfa kapalıyken süre ilerlemez).
      if (document.visibilityState === "visible" && delta < 5) {
        elapsedRef.current = Math.min(IELTS_MAX_DURATION_SECONDS, elapsedRef.current + delta);
        setElapsed(Math.floor(elapsedRef.current));
      }
    }, 1000);
    const save = setInterval(persist, DRAFT_INTERVAL_MS);
    const flush = () => {
      if (document.visibilityState === "hidden") persist();
    };
    document.addEventListener("visibilitychange", flush);
    window.addEventListener("pagehide", persist);
    return () => {
      clearInterval(tick);
      clearInterval(save);
      clearTimeout(debounce.current);
      document.removeEventListener("visibilitychange", flush);
      window.removeEventListener("pagehide", persist);
      persist();
    };
  }, [writing, persist]);

  const onInput = () => {
    setWords(countWords(textRef.current?.value ?? ""));
    clearTimeout(debounce.current);
    debounce.current = setTimeout(persist, DRAFT_DEBOUNCE_MS);
  };

  const start = (useAi: boolean) => {
    setNotice(null);
    setError(null);
    startPreparing(async () => {
      const res = await startWritingAction(kind, useAi);
      if (!res) {
        setError(t.prepareFailed);
        return;
      }
      if (res.aiFallback) setNotice(t.aiFallback);
      promptRef.current = res.prompt;
      elapsedRef.current = 0;
      setElapsed(0);
      setWords(0);
      writeDraft(kind, { prompt: res.prompt, text: "", elapsedSeconds: 0, savedAt: new Date().toISOString() });
      setPhase({ name: "writing", prompt: res.prompt, restoredText: "" });
    });
  };

  const discard = () => {
    if (!confirmDiscard) {
      setConfirmDiscard(true);
      return;
    }
    setConfirmDiscard(false);
    writeDraft(kind, null);
    promptRef.current = null;
    if (textRef.current) textRef.current.value = "";
    elapsedRef.current = 0;
    setElapsed(0);
    setWords(0);
    setNotice(null);
    setPhase({ name: "start" });
  };

  const submit = () => {
    const prompt = promptRef.current;
    const response = (textRef.current?.value ?? "").trim();
    if (!prompt) return;
    if (response === "" || response.length > IELTS_RESPONSE_MAX) {
      setError(t.invalid);
      return;
    }
    persist();
    setError(null);
    const elapsedSeconds = Math.min(IELTS_MAX_DURATION_SECONDS, Math.floor(elapsedRef.current));
    startSaving(async () => {
      const res = await saveAttemptAction({ kind, prompt, response, elapsedSeconds });
      if (!res.ok) {
        setError(res.error === "invalid" ? t.invalid : t.failed);
        return;
      }
      writeDraft(kind, null);
      promptRef.current = null;
      // Sayfa gizli tutulup geri gelirse (Activity) eski konu değil başlangıç ekranı görünsün.
      if (textRef.current) textRef.current.value = "";
      elapsedRef.current = 0;
      setPhase({ name: "start" });
      const params = new URLSearchParams({ xp: String(res.xpGained) });
      if (!res.feedback.ok) params.set("ai", res.feedback.reason);
      if (res.dayJustCompleted) params.set("dayDone", "1");
      router.push(`/ielts/${res.id}?${params.toString()}`);
    });
  };

  if (phase.name === "loading") return <p className="text-muted">{tr.today.loading}</p>;

  if (phase.name === "start") {
    return (
      <section className="space-y-4 rounded-2xl border border-border bg-surface p-4" data-testid="ielts-start">
        <p>{kind === "writing_task1" ? t.task1Intro : t.task2Intro}</p>
        {notice && <p className="rounded-xl bg-warning/10 px-4 py-3 text-sm">{notice}</p>}
        {error && (
          <p role="alert" className="rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">
            {error}
          </p>
        )}
        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={() => start(false)}
            disabled={preparing || !hydrated}
            className="min-h-12 rounded-xl bg-accent px-4 font-semibold text-white hover:opacity-90 disabled:opacity-60"
          >
            {preparing ? t.preparing : kind === "writing_task1" ? t.startTask1 : t.startBank}
          </button>
          {kind === "writing_task2" && aiEnabled && (
            <button
              type="button"
              onClick={() => start(true)}
              disabled={preparing || !hydrated}
              className="min-h-12 rounded-xl border border-accent/40 bg-accent-soft px-4 font-medium text-accent disabled:opacity-60"
            >
              {t.startAi}
            </button>
          )}
        </div>
      </section>
    );
  }

  const prompt = phase.prompt;
  const over = overtimeSeconds(elapsed, limit);
  const reached = words >= minWords;

  return (
    <div className="space-y-4">
      <div
        className="sticky top-0 z-20 -mx-4 border-b border-border bg-background/95 px-4 py-2 backdrop-blur md:-mx-10 md:px-10"
        style={vvTop > 0 ? { transform: `translateY(${vvTop}px)` } : undefined}
        data-testid="ielts-status"
      >
        <div className="flex items-center justify-between gap-3 text-sm" aria-live="off">
          {over > 0 ? (
            <span className="rounded-full bg-warning/15 px-2.5 py-0.5 font-semibold text-warning" data-testid="ielts-timer">
              {t.overtime(overtimeMinutes(over))}
            </span>
          ) : (
            <span className="tabular-nums" data-testid="ielts-timer">
              <span className="text-muted">{t.remaining} </span>
              <span className="font-semibold">{formatClock(remainingSeconds(elapsed, limit))}</span>
            </span>
          )}
          <span className="tabular-nums" data-testid="ielts-word-count">
            <span className={reached ? "font-semibold text-success" : "font-semibold"}>{t.words(words)}</span>
            <span className="text-muted"> · {t.minWords(minWords)}</span>
          </span>
        </div>
      </div>

      {notice && <p className="rounded-xl bg-warning/10 px-4 py-3 text-sm">{notice}</p>}

      <section className="space-y-3 rounded-2xl border border-border bg-surface p-4" data-testid="ielts-prompt">
        <p className="text-xs text-muted">
          {t.question} · {prompt.origin === "ai" ? t.fromAi : t.fromBank}
          {prompt.task === "writing_task2" ? ` · ${tr.ielts.task2Types[prompt.task2_type]}` : ""}
        </p>
        <TappableText as="p" context="ielts" className="font-medium leading-relaxed">
          {prompt.text}
        </TappableText>
        {prompt.task === "writing_task1" && <Task1Chart data={prompt.chart} />}
      </section>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="space-y-3"
      >
        <label htmlFor="ielts-response" className="block text-sm font-medium">
          {t.answerLabel}
        </label>
        <textarea
          id="ielts-response"
          ref={textRef}
          name="response"
          rows={14}
          maxLength={IELTS_RESPONSE_MAX}
          lang="en"
          autoCapitalize="sentences"
          spellCheck={false}
          placeholder={t.placeholder}
          onInput={onInput}
          className="w-full rounded-xl border border-border bg-background p-3 text-base leading-relaxed"
        />
        <p className="text-xs text-muted">{t.draftNote}</p>
        {!reached && words > 0 && <p className="text-sm text-muted">{t.underMin(words, minWords)}</p>}
        <p className="text-xs text-muted">{aiEnabled ? t.privacy : t.aiOff}</p>
        {error && (
          <p role="alert" className="rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={saving || !hydrated}
          className="min-h-12 w-full rounded-xl bg-accent px-4 font-semibold text-white hover:opacity-90 disabled:opacity-60"
        >
          {saving ? (aiEnabled ? t.sending : t.saving) : aiEnabled ? t.submit : t.submitNoAi}
        </button>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <button type="button" onClick={discard} className="min-h-11 text-muted underline">
            {confirmDiscard ? t.discardConfirm : t.discard}
          </button>
          <Link href="/ielts" className="min-h-11 content-center text-accent hover:underline">
            {t.back}
          </Link>
        </div>
      </form>
    </div>
  );
}
