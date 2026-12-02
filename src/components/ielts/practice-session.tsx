"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { TappableText } from "@/components/dictionary/tappable-text";
import { startPracticeAction, submitPracticeAction } from "@/app/(app)/ielts/practice-actions";
import { useHydrated } from "@/hooks/use-hydrated";
import { useSpeechQueue } from "@/hooks/use-speech-queue";
import { tr } from "@/i18n/tr";
import { BRITISH_COUNCIL_IELTS_READY } from "@/lib/ielts/links";
import { PARAGRAPH_LETTERS, type PracticeQuestion, type PublicListening, ROMAN, TFNG } from "@/lib/ielts/practice";
import type { StartedPractice } from "@/lib/ielts/practice-server";
import type { PracticeKind } from "@/lib/ielts/tasks";

const t = tr.ielts.practice;

export function PracticeLabel() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <span className="rounded-full bg-warning/15 px-2.5 py-0.5 text-xs font-medium text-warning" data-testid="practice-label">
        {t.label}
      </span>
      <a
        href={BRITISH_COUNCIL_IELTS_READY}
        target="_blank"
        rel="noopener noreferrer"
        className="text-sm text-accent underline"
        data-testid="bc-link"
      >
        {t.bcLink}
      </a>
    </div>
  );
}

/**
 * Reading ya da Listening alıştırması (SPEC 9.4): üret → cevapla → gönder. Cevapları sunucu kontrol eder; istemcide
 * cevap yoktur. Listening metni sesli okunur, cevaplar gönderilene kadar gizlidir.
 */
export function PracticeSession({ kind }: { kind: PracticeKind }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [started, setStarted] = useState<StartedPractice | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const startedAt = useRef(0);
  const formRef = useRef<HTMLFormElement>(null);

  const begin = () => {
    setError(null);
    startTransition(async () => {
      const res = await startPracticeAction(kind);
      if (!res) {
        setError(t.prepareFailed);
        return;
      }
      startedAt.current = Date.now();
      setStarted(res);
    });
  };

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!started) return;
    const data = new FormData(e.currentTarget);
    const answers = started.content.questions.map((q) => String(data.get(`q${q.n}`) ?? "").trim());
    setError(null);
    startTransition(async () => {
      const res = await submitPracticeAction({
        id: started.id,
        answers,
        elapsedSeconds: Math.min(4 * 60 * 60, Math.max(0, Math.round((Date.now() - startedAt.current) / 1000))),
      });
      if (!res) {
        setError(t.failed);
        return;
      }
      router.push(`/ielts/${started.id}`);
    });
  };

  return (
    <div className="space-y-4">
      <PracticeLabel />
      {error && (
        <p role="alert" className="rounded-xl bg-danger/10 p-3 text-sm">
          {error}
        </p>
      )}
      {!started ? (
        <section className="space-y-3 rounded-2xl border border-border bg-surface p-4">
          <p>{t[kind].intro}</p>
          <button
            type="button"
            onClick={begin}
            disabled={pending || !hydrated}
            className="min-h-12 w-full rounded-xl bg-accent px-4 font-semibold text-white hover:opacity-90 disabled:opacity-60"
          >
            {pending ? t.preparing : t.start}
          </button>
        </section>
      ) : (
        <form ref={formRef} onSubmit={submit} className="space-y-4" data-testid="practice-form">
          <p className="text-xs text-muted">
            {started.origin === "ai" ? t.fromAi : t.fromBank}
          </p>
          <TappableText as="h2" context="ielts" className="text-xl font-semibold">
            {started.content.title}
          </TappableText>
          {started.kind === "reading" ? (
            <TappableText as="article" context="ielts" className="space-y-3 rounded-2xl border border-border bg-surface p-4" data-testid="passage">
              {started.content.paragraphs.map((p, i) => (
                <p key={PARAGRAPH_LETTERS[i]} className="leading-relaxed">
                  <span className="mr-2 font-semibold">{PARAGRAPH_LETTERS[i]}</span>
                  {p}
                </p>
              ))}
            </TappableText>
          ) : (
            <ListeningPlayer content={started.content} />
          )}
          <Questions
            questions={started.content.questions}
            headingOptions={started.kind === "reading" ? started.content.headingOptions : []}
          />
          <button
            type="submit"
            disabled={pending || !hydrated}
            className="min-h-12 w-full rounded-xl bg-accent px-4 font-semibold text-white hover:opacity-90 disabled:opacity-60"
            data-testid="practice-submit"
          >
            {pending ? t.submitting : t.submit}
          </button>
        </form>
      )}
    </div>
  );
}

function ListeningPlayer({ content }: { content: PublicListening }) {
  const q = useSpeechQueue(content.lines);
  return (
    <section className="space-y-3 rounded-2xl border border-border bg-surface p-4" data-testid="listening-player">
      {q.supported ? (
        <>
          <div className="flex flex-col gap-2 sm:flex-row">
            {q.status === "playing" ? (
              <button
                type="button"
                onClick={q.pause}
                className="min-h-12 flex-1 rounded-xl bg-accent px-4 font-semibold text-white hover:opacity-90"
              >
                {t.pause}
              </button>
            ) : (
              <button
                type="button"
                onClick={q.play}
                className="min-h-12 flex-1 rounded-xl bg-accent px-4 font-semibold text-white hover:opacity-90"
                data-testid="listening-play"
              >
                {q.status === "paused" ? t.resume : t.play}
              </button>
            )}
            <button
              type="button"
              onClick={q.restart}
              className="min-h-12 flex-1 rounded-xl border border-border bg-surface px-4 font-medium hover:bg-surface-hover"
            >
              {t.restart}
            </button>
          </div>
          <div
            className="h-2 overflow-hidden rounded-full bg-surface-hover"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={q.total}
            aria-valuenow={q.position}
          >
            <div className="h-full bg-accent" style={{ width: `${q.total ? Math.min(100, (q.position / q.total) * 100) : 0}%` }} />
          </div>
          <p className="text-xs text-muted">{q.status === "playing" ? t.playing : t.scriptHidden}</p>
        </>
      ) : (
        <>
          <p role="note" className="text-sm">
            {t.ttsMissing}
          </p>
          <details>
            <summary className="cursor-pointer text-accent">{t.showScript}</summary>
            <div className="mt-2 space-y-1" lang="en">
              {content.lines.map((l, i) => (
                <p key={i}>
                  <span className="font-semibold">{l.speaker}: </span>
                  {l.text}
                </p>
              ))}
            </div>
          </details>
        </>
      )}
    </section>
  );
}

function Questions({ questions, headingOptions }: { questions: PracticeQuestion[]; headingOptions: string[] }) {
  const tfng = questions.filter((q) => q.kind === "tfng");
  const headings = questions.filter((q) => q.kind === "heading");
  const mcq = questions.filter((q) => q.kind === "mcq");
  const gaps = questions.filter((q) => q.kind === "gap");
  const box = "space-y-3 rounded-2xl border border-border bg-surface p-4";
  return (
    <div className="space-y-4" lang="en">
      {tfng.length > 0 && (
        <fieldset className={box}>
          <legend className="px-1 font-semibold" lang="tr">
            {t.tfngTitle}
          </legend>
          <p className="text-xs text-muted" lang="tr">
            {t.tfngHint}
          </p>
          {tfng.map((q) =>
            q.kind === "tfng" ? (
              <div key={q.n} className="space-y-1" data-testid={`q-${q.n}`}>
                <p>
                  <span className="font-semibold tabular-nums">{q.n}. </span>
                  {q.text}
                </p>
                <div className="flex flex-wrap gap-3 text-sm">
                  {TFNG.map((v) => (
                    <label key={v} className="flex min-h-10 items-center gap-1.5">
                      <input type="radio" name={`q${q.n}`} value={v} />
                      {t.tfng[v]}
                    </label>
                  ))}
                </div>
              </div>
            ) : null,
          )}
        </fieldset>
      )}
      {headings.length > 0 && (
        <fieldset className={box}>
          <legend className="px-1 font-semibold" lang="tr">
            {t.headingsTitle}
          </legend>
          <div>
            <p className="text-sm font-medium" lang="tr">
              {t.headingsList}
            </p>
            <ol className="text-sm">
              {headingOptions.map((h, i) => (
                <li key={h}>
                  <span className="font-semibold">{ROMAN[i]}</span> {h}
                </li>
              ))}
            </ol>
          </div>
          {headings.map((q) =>
            q.kind === "heading" ? (
              <label key={q.n} className="flex flex-wrap items-center gap-2" data-testid={`q-${q.n}`}>
                <span className="font-semibold tabular-nums">{q.n}.</span>
                <span lang="tr">{t.headingFor(q.paragraph)}</span>
                <select name={`q${q.n}`} defaultValue="" className="min-h-10 rounded-lg border border-border bg-background px-2">
                  <option value="" lang="tr">
                    {t.choose}
                  </option>
                  {headingOptions.map((h, i) => (
                    <option key={h} value={String(i)}>
                      {ROMAN[i]}
                    </option>
                  ))}
                </select>
              </label>
            ) : null,
          )}
        </fieldset>
      )}
      {mcq.length > 0 && (
        <fieldset className={box}>
          <legend className="px-1 font-semibold" lang="tr">
            {t.mcqTitle}
          </legend>
          {mcq.map((q) =>
            q.kind === "mcq" ? (
              <div key={q.n} className="space-y-1" data-testid={`q-${q.n}`}>
                <p>
                  <span className="font-semibold tabular-nums">{q.n}. </span>
                  {q.text}
                </p>
                {q.options.map((o, i) => (
                  <label key={o} className="flex min-h-10 items-center gap-2 text-sm">
                    <input type="radio" name={`q${q.n}`} value={String(i)} />
                    <span className="font-semibold">{"ABC"[i]}</span> {o}
                  </label>
                ))}
              </div>
            ) : null,
          )}
        </fieldset>
      )}
      {gaps.length > 0 && (
        <fieldset className={box}>
          <legend className="px-1 font-semibold" lang="tr">
            {t.gapsTitle(gaps[0]!.n, gaps[gaps.length - 1]!.n)}
          </legend>
          {gaps.map((q) =>
            q.kind === "gap" ? (
              <label key={q.n} className="block space-y-1" data-testid={`q-${q.n}`}>
                <span className="block">
                  <span className="font-semibold tabular-nums">{q.n}. </span>
                  {q.text}
                </span>
                <input
                  type="text"
                  name={`q${q.n}`}
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={60}
                  placeholder={t.gapPlaceholder}
                  className="min-h-11 w-full rounded-lg border border-border bg-background px-3"
                />
              </label>
            ) : null,
          )}
        </fieldset>
      )}
    </div>
  );
}
