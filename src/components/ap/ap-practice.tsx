"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, useTransition } from "react";
import { finishPracticeAction, startPracticeAction, submitAnswerAction } from "@/app/(app)/ap/actions";
import { ChoiceText, CodeBlock } from "@/components/ap/code-block";
import { TappableText } from "@/components/dictionary/tappable-text";
import { useHydrated } from "@/hooks/use-hydrated";
import { tr } from "@/i18n/tr";
import { PRACTICE_LENGTHS } from "@/lib/ap/selection";
import { answer, currentQuestion, mainRoundFinished, mainScore, next, startSession } from "@/lib/ap/session";
import { type ApPracticeState, useApPracticeStore } from "@/stores/ap-store";

const t = tr.ap.practice;
const LETTERS = ["A", "B", "C", "D"] as const;

type UnitOption = { id: number; title: string };
type TopicOption = { id: string; unit: number; title: string };

/**
 * AP pratik oturumu (docs/AP_SPEC.md 5): kurulum → sorular (ilk cevap kaydedilir) → oturum sonu tekrar → sonuç.
 * Oturum tarayıcıda saklanır; sayfa yenilense de devam eder.
 */
export function ApPractice({
  units,
  topics,
  mode,
  initialUnit,
  mistakesCount,
}: {
  units: UnitOption[];
  topics: TopicOption[];
  mode: "practice" | "mistakes";
  initialUnit: number | null;
  mistakesCount: number;
}) {
  const hydrated = useHydrated();
  const current = useApPracticeStore((s) => s.current);
  const setCurrent = useApPracticeStore((s) => s.set);

  // Sayfa açılırken bitmiş bir oturum kaldıysa (sonuç ekranından ayrılınmış) yeni kurulum gösterilir.
  // Yarım kalan oturum ise kaldığı yerden devam eder.
  useEffect(() => {
    if (useApPracticeStore.getState().current?.session.done) setCurrent(null);
  }, [setCurrent]);

  if (!hydrated) return <p className="text-muted">{tr.today.loading}</p>;
  if (current) return <Session state={current} setState={setCurrent} />;
  return (
    <Setup
      units={units}
      topics={topics}
      mode={mode}
      initialUnit={initialUnit}
      mistakesCount={mistakesCount}
      onStarted={setCurrent}
    />
  );
}

function Setup({
  units,
  topics,
  mode,
  initialUnit,
  mistakesCount,
  onStarted,
}: {
  units: UnitOption[];
  topics: TopicOption[];
  mode: "practice" | "mistakes";
  initialUnit: number | null;
  mistakesCount: number;
  onStarted: (s: ApPracticeState) => void;
}) {
  const [unit, setUnit] = useState<number | null>(initialUnit);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const start = (form: FormData) => {
    setError(null);
    const topic = String(form.get("topic") ?? "");
    const length = Number(form.get("length") ?? 10);
    startTransition(async () => {
      const res = await startPracticeAction({
        mode,
        unit,
        topic: mode === "practice" && topic ? topic : null,
        length: mode === "mistakes" ? 20 : length,
      });
      if (!res) {
        setError(mode === "mistakes" ? t.mistakesNone : t.startFailed);
        return;
      }
      onStarted({
        questions: res.questions,
        session: startSession(res.attemptId, res.questions.map((q) => q.id)),
        finished: false,
        selected: null,
      });
    });
  };

  if (mode === "mistakes") {
    return (
      <form action={start} className="space-y-4 rounded-2xl border border-border bg-surface p-5">
        <p>{mistakesCount > 0 ? t.mistakesIntro(Math.min(mistakesCount, 20)) : t.mistakesNone}</p>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={pending || mistakesCount === 0}
          className="min-h-11 rounded-xl bg-accent px-5 py-2.5 font-semibold text-white disabled:opacity-50"
        >
          {pending ? t.starting : t.start}
        </button>
      </form>
    );
  }

  const unitTopics = topics.filter((tp) => unit === null || tp.unit === unit);
  return (
    <form action={start} className="space-y-4 rounded-2xl border border-border bg-surface p-5" data-testid="ap-setup">
      <p className="text-sm text-muted">{t.intro}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block space-y-1.5">
          <span className="block text-sm font-medium">{t.unit}</span>
          <select
            name="unit"
            value={unit ?? ""}
            onChange={(e) => setUnit(e.target.value ? Number(e.target.value) : null)}
            className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-base"
          >
            <option value="">{t.allUnits}</option>
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.id}. {u.title}
              </option>
            ))}
          </select>
        </label>
        <label className="block space-y-1.5">
          <span className="block text-sm font-medium">{t.topic}</span>
          <select name="topic" defaultValue="" className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-base">
            <option value="">{t.allTopics}</option>
            {unitTopics.map((tp) => (
              <option key={tp.id} value={tp.id}>
                {tp.id} {tp.title}
              </option>
            ))}
          </select>
        </label>
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{t.length}</legend>
        <div className="flex flex-wrap gap-3">
          {PRACTICE_LENGTHS.map((n) => (
            <label key={n} className="flex min-h-11 items-center gap-2 rounded-xl border border-border px-3">
              <input type="radio" name="length" value={n} defaultChecked={n === 10} className="size-4 accent-[var(--accent)]" />
              {t.lengthValue(n)}
            </label>
          ))}
        </div>
      </fieldset>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        data-testid="ap-start"
        className="min-h-11 rounded-xl bg-accent px-5 py-2.5 font-semibold text-white disabled:opacity-50"
      >
        {pending ? t.starting : t.start}
      </button>
    </form>
  );
}

function Session({ state, setState }: { state: ApPracticeState; setState: (s: ApPracticeState | null) => void }) {
  const { session, questions, selected } = state;
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const id = currentQuestion(session);
  const q = questions.find((x) => x.id === id) ?? null;
  const answered = session.answers.length > session.index;
  const given = answered ? session.answers[session.index] : null;

  const check = useCallback(() => {
    if (!q || selected === null || answered) return;
    const correct = selected === q.answer;
    setError(null);
    if (session.round > 0) {
      setState({ ...state, session: answer(session, selected, correct) });
      return;
    }
    startTransition(async () => {
      const res = await submitAnswerAction({ attemptId: session.attemptId, questionId: q.id, chosen: selected });
      if (!res) {
        setError(t.saveFailed);
        return;
      }
      setState({ ...state, session: answer(session, selected, res.correct) });
    });
  }, [q, selected, answered, session, state, setState]);

  const advance = useCallback(() => {
    if (!answered) return;
    const moved = next(session);
    if (!state.finished && mainRoundFinished(moved) && (moved.round > 0 || moved.done)) {
      startTransition(async () => {
        await finishPracticeAction(session.attemptId);
        setState({ ...state, session: moved, finished: true, selected: null });
      });
      return;
    }
    setState({ ...state, session: moved, selected: null });
  }, [answered, session, state, setState]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      const n = Number(e.key);
      if (!answered && n >= 1 && n <= 4) setState({ ...state, selected: n - 1 });
      if (e.key === "Enter") {
        e.preventDefault();
        if (answered) advance();
        else check();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [answered, advance, check, state, setState]);

  if (session.done) return <Result state={state} onReset={() => setState(null)} />;
  if (!q) return null;

  const total = session.items.length;
  return (
    <article className="space-y-4" data-testid="ap-question" data-question-id={q.id}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
        <span data-testid="ap-progress">
          {session.round === 0 ? t.question(session.index + 1, total) : t.retryRound(session.round, total)}
        </span>
        <span>
          {q.topic} · {q.skill}
        </span>
      </div>
      <TappableText as="p" context="ap" disabled={!answered} className="text-base font-medium">
        {q.stem}
      </TappableText>
      {q.code && <CodeBlock lines={q.code} />}
      {q.segment && <CodeBlock lines={q.segment} testId="code-segment" />}

      <div role="radiogroup" aria-label={t.choicesLabel} className="space-y-2">
        {q.choices.map((choice, i) => {
          const isSel = (answered ? given?.chosen : selected) === i;
          const isRight = answered && i === q.answer;
          const isWrongPick = answered && isSel && i !== q.answer;
          const tone = isRight
            ? "border-success bg-success/10"
            : isWrongPick
              ? "border-danger bg-danger/10"
              : isSel
                ? "border-accent bg-accent-soft"
                : "border-border bg-surface hover:bg-surface-hover";
          return (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={isSel}
              disabled={answered || pending}
              onClick={() => setState({ ...state, selected: i })}
              data-testid={`ap-choice-${i}`}
              className={`flex w-full min-w-0 items-start gap-3 rounded-xl border p-3 text-left disabled:cursor-default ${tone}`}
            >
              <span className="shrink-0 font-semibold">{LETTERS[i]}</span>
              <span className="min-w-0 flex-1">
                <ChoiceText text={choice} code={q.choices_code === true} />
              </span>
            </button>
          );
        })}
      </div>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      {answered && given && (
        <section
          aria-live="polite"
          data-testid="ap-feedback"
          className={`space-y-2 rounded-xl border p-4 ${given.correct ? "border-success/40 bg-success/5" : "border-danger/40 bg-danger/5"}`}
        >
          <p className={`font-semibold ${given.correct ? "text-success" : "text-danger"}`}>
            {given.correct ? t.correct : `${t.wrong} · ${t.correctAnswer(LETTERS[q.answer])}`}
          </p>
          <h3 className="text-sm font-medium text-muted">{t.explanation}</h3>
          <TappableText as="p" context="ap" className="text-sm" data-testid="ap-explanation">
            {q.explanation_tr}
          </TappableText>
        </section>
      )}

      <div className="flex justify-end">
        {answered ? (
          <button
            type="button"
            onClick={advance}
            disabled={pending}
            data-testid="ap-next"
            className="min-h-11 rounded-xl bg-accent px-5 py-2.5 font-semibold text-white disabled:opacity-50"
          >
            {session.index + 1 < total ? t.next : t.finish}
          </button>
        ) : (
          <button
            type="button"
            onClick={check}
            disabled={selected === null || pending}
            data-testid="ap-check"
            className="min-h-11 rounded-xl bg-accent px-5 py-2.5 font-semibold text-white disabled:opacity-50"
          >
            {t.check}
          </button>
        )}
      </div>
    </article>
  );
}

function Result({ state, onReset }: { state: ApPracticeState; onReset: () => void }) {
  const { correct, total } = mainScore(state.session);
  const wrong = state.questions.filter((q) => state.session.main[q.id] === false);
  return (
    <section className="space-y-4 rounded-2xl border border-border bg-surface p-5" data-testid="ap-result">
      <h2 className="text-xl font-semibold">{t.resultTitle}</h2>
      <p className="text-2xl font-semibold tabular-nums" data-testid="ap-score">
        {t.score(correct, total)}
      </p>
      {wrong.length > 0 && (
        <ul className="space-y-1 text-sm text-muted">
          {wrong.map((q) => (
            <li key={q.id}>
              {q.topic} · {q.stem}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={onReset}
          data-testid="ap-again"
          className="min-h-11 rounded-xl bg-accent px-5 py-2.5 font-semibold text-white"
        >
          {t.again}
        </button>
        <Link href="/ap/mistakes" className="inline-flex min-h-11 items-center rounded-xl border border-border px-5 py-2.5">
          {t.toMistakes}
        </Link>
        <Link href="/ap" className="inline-flex min-h-11 items-center rounded-xl border border-border px-5 py-2.5">
          {tr.ap.back}
        </Link>
      </div>
    </section>
  );
}
