"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { TappableText } from "@/components/dictionary/tappable-text";
import { startErrorPracticeAction, submitErrorPracticeAction } from "@/app/(app)/errors/actions";
import { AnswerForm, AnswerResult } from "@/components/quiz/answer-parts";
import { DiffView } from "@/components/text/diff-view";
import { useHotkeys } from "@/hooks/use-hotkeys";
import { useKeepInView } from "@/hooks/use-keep-in-view";
import { tr } from "@/i18n/tr";
import { aiFailText } from "@/lib/ai-fail-text";
import { checkPracticeAnswer, isPracticePassing, type PracticeAnswer, scorePractice } from "@/lib/error-practice";
import { type PracticeProgress, useStudyStore, useStudyStoreHydrated } from "@/stores/study-store";

const t = tr.errorPractice;

/**
 * "Hatalarımdan çalış" (SPEC 7.4). Sorular bir kez üretilir (yapay zekâ açıksa TEK istek) ve bu cihazda saklanır;
 * sayfa yenilense de aynı alıştırmadan devam edilir. Cevap kontrolü ve sonuç paneli kelime sınavıyla ortak.
 */
export function ErrorPracticeSession({ date }: { date: string }) {
  const hydrated = useStudyStoreHydrated();
  if (!hydrated) return <p className="text-muted">{t.loading}</p>;
  return <Inner storageKey={`${date}:errors`} />;
}

function Inner({ storageKey }: { storageKey: string }) {
  const progress = useStudyStore((s) => s.practices[storageKey]);
  const setPractice = useStudyStore((s) => s.setPractice);
  const clearPractice = useStudyStore((s) => s.clearPractice);
  const [startState, setStartState] = useState<"idle" | "empty" | "error">("idle");
  const [starting, startTransition] = useTransition();

  const start = () => {
    setStartState("idle");
    startTransition(async () => {
      const res = await startErrorPracticeAction();
      if (res.status === "ready") {
        setPractice(storageKey, {
          source: res.source,
          ...(res.aiFailed ? { aiFailed: res.aiFailed } : {}),
          questions: res.questions,
          index: 0,
          answers: [],
          phase: "question",
        });
      } else setStartState(res.status === "empty" ? "empty" : "error");
    });
  };

  if (!progress) {
    if (startState === "empty") return <p className="rounded-2xl border border-border bg-surface p-4 text-muted">{t.empty}</p>;
    return (
      <div className="space-y-3 rounded-2xl border border-border bg-surface p-4">
        <p className="text-sm text-muted">{t.startHint}</p>
        {startState === "error" && (
          <p role="alert" className="text-sm text-danger">
            {t.startError}
          </p>
        )}
        <button
          type="button"
          onClick={start}
          disabled={starting}
          className="min-h-12 w-full rounded-xl bg-accent px-4 font-semibold text-white hover:opacity-90 disabled:opacity-60"
        >
          {starting ? t.preparing : t.start}
        </button>
      </div>
    );
  }

  return (
    <Running
      progress={progress}
      update={(p) => setPractice(storageKey, p)}
      restart={() => {
        clearPractice(storageKey);
        setStartState("idle");
      }}
    />
  );
}

function Running({
  progress,
  update,
  restart,
}: {
  progress: PracticeProgress;
  update: (p: PracticeProgress) => void;
  restart: () => void;
}) {
  const { questions, index, answers, phase } = progress;
  const q = questions[index];
  const answer = q ? answers.find((a) => a.questionId === q.id) : undefined;
  const sectionRef = useRef<HTMLElement>(null);
  useKeepInView(sectionRef, phase === "question");
  const [saveError, setSaveError] = useState(false);
  const [saving, startSaving] = useTransition();

  const next = () => {
    if (phase !== "feedback") return;
    if (index + 1 < questions.length) update({ ...progress, index: index + 1, phase: "question" });
    else update({ ...progress, phase: "result" });
  };
  useHotkeys([{ key: "Enter", handler: next, inButtons: false }], phase === "feedback");

  const submit = (text: string) => {
    if (!q) return;
    const a: PracticeAnswer = { questionId: q.id, answer: text, appealed: false, result: checkPracticeAnswer(text, q) };
    update({ ...progress, answers: [...answers.filter((x) => x.questionId !== q.id), a], phase: "feedback" });
  };

  const appeal = (questionId: string) =>
    update({ ...progress, answers: answers.map((a) => (a.questionId === questionId ? { ...a, appealed: true } : a)) });

  const save = () => {
    setSaveError(false);
    startSaving(async () => {
      const res = await submitErrorPracticeAction({
        source: progress.source,
        questions,
        answers: answers.map(({ questionId, answer: text, appealed }) => ({ questionId, answer: text, appealed })),
      });
      if (!res.ok) {
        setSaveError(true);
        return;
      }
      update({ ...progress, phase: "saved", saved: res.result });
    });
  };

  const header = (
    <div className="space-y-1">
      <p className="text-sm font-medium text-muted">{progress.source === "ai" ? t.sourceAi : t.sourceOwn}</p>
      {progress.aiFailed && (
        <p role="note" className="rounded-xl bg-warning/10 px-3 py-2 text-sm">
          {aiFailText(progress.aiFailed, t.aiFallback)}
        </p>
      )}
    </div>
  );

  if (phase === "result" || phase === "saved") {
    const score = scorePractice(answers);
    const wrong = questions.filter((qq) => {
      const a = answers.find((x) => x.questionId === qq.id);
      return !a || !isPracticePassing(a);
    });
    return (
      <section className="space-y-4">
        {header}
        <div className="rounded-2xl border border-border bg-surface p-4">
          <h2 className="text-lg font-semibold">{t.resultTitle}</h2>
          <p className="mt-1 text-2xl font-semibold tabular-nums" data-testid="practice-score">
            {t.score(score.correct, score.total, score.percent)}
          </p>
        </div>
        {wrong.length > 0 && (
          <ul className="space-y-2">
            {wrong.map((qq) => {
              const a = answers.find((x) => x.questionId === qq.id);
              return (
                <li key={qq.id} className="space-y-1 rounded-xl border border-danger/30 bg-danger/5 p-3 text-sm">
                  <TappableText as="p" context="errors">{qq.prompt}</TappableText>
                  <p>
                    {t.expected}: <TappableText context="errors" className="font-medium text-success">{qq.answer}</TappableText>
                  </p>
                  {a && (
                    <p className="text-muted">
                      {t.yourAnswer}: <TappableText context="errors">{a.answer || "—"}</TappableText>
                    </p>
                  )}
                  {phase === "result" && a && !a.appealed && (
                    <button type="button" onClick={() => appeal(qq.id)} className="text-xs font-medium text-accent underline">
                      {tr.quiz.appeal}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {phase === "result" ? (
          <>
            {saveError && (
              <p role="alert" className="text-sm text-danger">
                {t.saveError}
              </p>
            )}
            <button
              type="button"
              onClick={save}
              disabled={saving}
              className="min-h-12 w-full rounded-xl bg-accent px-4 font-semibold text-white hover:opacity-90 disabled:opacity-60"
            >
              {saving ? t.saving : t.save}
            </button>
          </>
        ) : (
          <div className="space-y-3">
            <p role="status" className="rounded-xl bg-success/10 px-4 py-3 text-success">
              {t.saved(progress.saved?.xpGained ?? 0)}
              {progress.saved?.dayJustCompleted && (
                <>
                  {" "}
                  <Link href="/?celebrate=1" className="font-medium underline">
                    {tr.celebration.title}
                  </Link>
                </>
              )}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={restart}
                className="rounded-xl border border-border bg-surface px-4 py-2.5 font-medium hover:bg-surface-hover"
              >
                {t.again}
              </button>
              <Link href="/errors" className="rounded-xl border border-border bg-surface px-4 py-2.5 font-medium hover:bg-surface-hover">
                {t.toErrors}
              </Link>
              <Link href="/" className="rounded-xl bg-accent px-4 py-2.5 font-semibold text-white hover:opacity-90">
                {t.toToday}
              </Link>
            </div>
          </div>
        )}
      </section>
    );
  }

  if (!q) return null;
  const sentence = q.kind !== "fill";
  const shown = answer?.appealed ? "correct" : answer?.result;

  return (
    <section ref={sectionRef} className="space-y-4">
      {header}
      <p className="text-sm text-muted tabular-nums">{tr.quiz.question(index + 1, questions.length)}</p>
      <div className="rounded-3xl border border-border bg-surface p-6">
        <p className="text-xs font-medium tracking-wide text-muted uppercase">
          {t.kinds[q.kind]} · {tr.errorCategories[q.category]}
        </p>
        {/* Soru cevaptan önce kapalı: anlamı doğru biçimi ele verebilir (SPEC 5.10). */}
        <TappableText
          as="p"
          context="errors"
          disabled={phase === "question" || !answer}
          className="mt-3 text-xl font-semibold"
          data-testid="practice-prompt"
        >
          {q.prompt}
        </TappableText>
      </div>

      {phase === "question" || !answer || !shown ? (
        <AnswerForm
          questionKey={q.id}
          onSubmit={submit}
          lang="en"
          multiline={sentence}
          placeholder={sentence ? t.placeholderSentence : t.placeholderFill}
        />
      ) : (
        <AnswerResult
          shown={shown}
          title={answer.appealed ? t.appealed : shown === "correct" ? t.correct : shown === "almost" ? t.almost : t.wrong}
          isLast={index + 1 >= questions.length}
          onNext={next}
          onAppeal={answer.result === "wrong" && !answer.appealed ? () => appeal(q.id) : undefined}
        >
          {shown !== "correct" || answer.appealed ? (
            <div className="space-y-1 text-sm">
              <p>
                {t.yourAnswer}: <TappableText context="errors">{answer.answer || "—"}</TappableText>
              </p>
              <p className="font-medium">
                {t.expected}: <TappableText context="errors">{q.answer}</TappableText>
              </p>
              {sentence && answer.answer.trim() !== "" && <DiffView context="errors" before={answer.answer} after={q.answer} />}
            </div>
          ) : null}
          {q.explanationTr && <p className="text-sm">{q.explanationTr}</p>}
        </AnswerResult>
      )}
    </section>
  );
}
