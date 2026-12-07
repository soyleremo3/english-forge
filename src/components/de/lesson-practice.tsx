"use client";

import { useState } from "react";
import { startDeLessonAction, submitDeLessonAction } from "@/app/(app)/german/actions";
import { AnswerForm, Feedback, NextButton } from "@/components/de/answer";
import { TappableText } from "@/components/dictionary/tappable-text";
import { useHydrated } from "@/hooks/use-hydrated";
import { tr } from "@/i18n/tr";
import type { DeLessonResult } from "@/lib/de/de-server";
import { filledSentence, gradeLessonAnswer, type LessonExercise, type LessonGrade, lessonById, lessonItemId } from "@/lib/de/grammar";

const t = tr.german;

// Ders alıştırması (DE_SPEC 15): sorular sırayla, her cevaptan sonra sonuç + kısa açıklama; sonda toplu kayıt
// (sunucu cevapları data/de/grammar.json'dan yeniden kontrol eder). Sorular cevaptan önce sözlüğe kapalı.

type Answered = { answer: string; grade: LessonGrade };
type Phase = { kind: "idle" } | { kind: "starting" } | { kind: "error" } | { kind: "session"; attemptId: number; round: number };

export function LessonPractice({ lessonId, total, best }: { lessonId: string; total: number; best: number | null }) {
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [bestScore, setBestScore] = useState(best);
  const hydrated = useHydrated();

  async function start(round: number) {
    setPhase({ kind: "starting" });
    const res = await startDeLessonAction(lessonId).catch(() => null);
    setPhase(res ? { kind: "session", attemptId: res.attemptId, round } : { kind: "error" });
  }

  if (phase.kind === "session") {
    return (
      <Session
        key={phase.attemptId}
        lessonId={lessonId}
        attemptId={phase.attemptId}
        onSaved={(r) => setBestScore(r.bestScore)}
        onAgain={() => void start(phase.round + 1)}
      />
    );
  }
  return (
    <div className="space-y-2">
      <p className="text-sm text-muted">{t.grammar.practiceIntro(total)}</p>
      {bestScore !== null && <p className="text-sm">{t.grammar.best(bestScore)}</p>}
      {phase.kind === "error" && (
        <p role="alert" className="text-danger">
          {t.grammar.startError}
        </p>
      )}
      <button
        type="button"
        disabled={!hydrated || phase.kind === "starting"}
        onClick={() => void start(0)}
        className="w-full rounded-xl bg-accent px-4 py-2 font-medium text-white disabled:opacity-60 sm:w-auto"
        data-testid="de-lesson-start"
      >
        {phase.kind === "starting" ? t.grammar.starting : t.grammar.start}
      </button>
    </div>
  );
}

function Session({
  lessonId,
  attemptId,
  onSaved,
  onAgain,
}: {
  lessonId: string;
  attemptId: number;
  onSaved: (r: DeLessonResult) => void;
  onAgain: () => void;
}) {
  const lesson = lessonById(lessonId);
  const exercises = lesson?.exercises ?? [];
  const [answers, setAnswers] = useState<Answered[]>([]);
  const [index, setIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [result, setResult] = useState<DeLessonResult | null>(null);
  const ex = exercises[index];
  const answered = answers[index];

  async function save(list: Answered[]) {
    if (!lesson) return;
    setSaving(true);
    setSaveError(false);
    const res = await submitDeLessonAction({
      attemptId,
      answers: exercises.map((e, i) => ({ itemId: lessonItemId(lesson, e), answer: list[i]?.answer ?? "" })),
    }).catch(() => null);
    setSaving(false);
    if (!res) setSaveError(true);
    else {
      setResult(res);
      onSaved(res);
    }
  }

  function submit(answer: string) {
    if (!ex) return;
    setAnswers((list) => [...list, { answer, grade: gradeLessonAnswer(ex, answer) }]);
  }

  if (!ex) {
    return (
      <div className="space-y-3" data-testid="de-lesson-result">
        {saving && <p>{t.quiz.saving}</p>}
        {saveError && (
          <div className="space-y-2">
            <p role="alert" className="text-danger">
              {t.quiz.saveError}
            </p>
            <button type="button" onClick={() => void save(answers)} className="rounded-xl border border-border px-4 py-2">
              {t.quiz.retrySave}
            </button>
          </div>
        )}
        {result && (
          <>
            <p className="text-2xl font-semibold">{t.grammar.score(result.correct, result.total, result.score)}</p>
            <p className="text-success">{result.alreadySaved ? t.quiz.alreadySaved : t.quiz.saved(result.xpGained)}</p>
            <p className="text-sm">{t.grammar.best(result.bestScore)}</p>
            <button type="button" onClick={onAgain} className="rounded-xl border border-border px-4 py-2 font-medium">
              {t.grammar.again}
            </button>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">{t.quiz.question(index + 1, exercises.length)}</p>
      <Prompt ex={ex} />
      {answered ? (
        <>
          <Feedback result={answered.grade.result} warning={answered.grade.warning} expected={answered.grade.expected} answer={answered.answer || "—"} />
          <div className="space-y-1 rounded-xl bg-surface p-3 text-sm" data-testid="de-lesson-why">
            <TappableText as="p" context="german" lang="de" className="font-medium">
              {filledSentence(ex)}
            </TappableText>
            <p>{ex.why}</p>
          </div>
          <NextButton
            label={index + 1 >= exercises.length ? t.quiz.seeResults : t.quiz.next}
            onNext={() => {
              const next = index + 1;
              setIndex(next);
              if (next >= exercises.length) void save(answers);
            }}
          />
        </>
      ) : ex.type === "choice" ? (
        <Choices key={ex.id} options={ex.c} onPick={submit} />
      ) : (
        <AnswerForm key={ex.id} lang="de" onSubmit={submit} />
      )}
    </div>
  );
}

function Prompt({ ex }: { ex: LessonExercise }) {
  return (
    <div className="space-y-1 rounded-2xl border border-border bg-surface p-4" data-testid="de-lesson-prompt">
      {ex.type === "choice" && <p className="text-sm text-muted">{ex.q ? t.grammar.chooseBlank : t.grammar.chooseSentence}</p>}
      {ex.q && (
        <p className="text-xl break-words" lang="de">
          {ex.q}
          {ex.type === "fill" && ex.hint && <span className="text-muted"> ({ex.hint})</span>}
        </p>
      )}
      <p className="text-sm text-muted" lang="tr">
        {t.grammar.meaning(ex.tr)}
      </p>
    </div>
  );
}

function Choices({ options, onPick }: { options: string[]; onPick: (answer: string) => void }) {
  const hydrated = useHydrated();
  return (
    <div className="grid gap-2">
      {options.map((o, i) => (
        <button
          key={o}
          type="button"
          disabled={!hydrated}
          onClick={() => onPick(o)}
          lang="de"
          className="rounded-xl border border-border bg-surface px-4 py-3 text-left hover:bg-surface-hover disabled:opacity-60"
          data-testid={`de-lesson-choice-${i}`}
        >
          {o}
        </button>
      ))}
    </div>
  );
}
