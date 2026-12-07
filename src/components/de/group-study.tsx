"use client";

import Link from "next/link";
import { useReducer, useState } from "react";
import { markDeKnownAction, submitDeGroupQuizAction, undoDeKnownAction } from "@/app/(app)/german/actions";
import { ArticleWord } from "@/components/de/article-word";
import { AnswerForm, Feedback, NextButton } from "@/components/de/answer";
import { SpeakButton } from "@/components/de/speak-button";
import { GrammarLines, MeaningLines } from "@/components/de/word-details";
import { useUndoToast } from "@/components/ui/undo-toast";
import { tr } from "@/i18n/tr";
import type { DeGroupQuizResult } from "@/lib/de/de-server";
import { type DeGrade, type DeQuizDirection, type DeStudyWord, expectedDe, gradeDe, speechText } from "@/lib/de/word";
import { createSession, currentWordId, sessionReducer, shuffled } from "@/lib/study/group-session";

const t = tr.german;

// Almanca grup çalışması (DE_SPEC 5): kart turu (group-session durum makinesi) → grup sınavı (TR→DE ve DE→TR)
// → kayıt. Sunucu cevapları yeniden kontrol eder.

type QuizItem = { wordId: number; direction: DeQuizDirection };
type Answered = QuizItem & { answer: string; grade: DeGrade; appealed: boolean };

type Props = {
  words: DeStudyWord[];
  groupIndex: number;
  groupCount: number;
  extra: boolean;
  requireArticle: boolean;
  shuffle: boolean;
  nextHref: string | null;
};

export function DeGroupStudy(props: Props) {
  const [words, setWords] = useState(props.words);
  const [state, dispatch] = useReducer(
    (s: ReturnType<typeof createSession>, a: Parameters<typeof sessionReducer>[1]) => sessionReducer(s, a, { shuffle: props.shuffle }),
    props.words.map((w) => w.wordId),
    createSession,
  );
  /** Sınav kelimeleri sınav başlarken sabitlenir (sonradan gelen bir değişiklik soruyu boşaltmasın). */
  const [quizWords, setQuizWords] = useState<DeStudyWord[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const undo = useUndoToast();
  const byId = new Map(words.map((w) => [w.wordId, w]));

  if (quizWords) return <DeGroupQuiz {...props} words={quizWords} />;

  const id = currentWordId(state);
  const word = id === null ? null : byId.get(id);

  async function tooEasy(w: DeStudyWord) {
    setBusy(true);
    setError(null);
    const res = await markDeKnownAction({ wordId: w.wordId, extra: props.extra });
    setBusy(false);
    if (!res) return setError(t.learn.tooEasyError);
    const replacement = res.replacement;
    if (replacement) setWords((list) => [...list.filter((x) => x.wordId !== replacement.wordId), replacement]);
    dispatch({ type: "replace", oldId: w.wordId, newId: replacement?.wordId ?? null });
    undo.show(t.learn.tooEasyDone(w.lemma), async () => {
      setBusy(true);
      const back = await undoDeKnownAction({
        wordId: w.wordId,
        replacementId: replacement?.wordId ?? null,
        groupIndex: res.groupIndex,
        extra: props.extra,
      });
      setBusy(false);
      if (!back?.restored) return;
      const restored = back.restored;
      setWords((list) => [...list.filter((x) => x.wordId !== restored.wordId), restored]);
      if (replacement) dispatch({ type: "replace", oldId: replacement.wordId, newId: restored.wordId });
      else dispatch({ type: "add", id: restored.wordId });
    });
  }

  return (
    <section className="space-y-4">
      <header className="flex items-baseline justify-between gap-2">
        <h1 className="text-xl font-semibold">
          {props.extra ? t.learn.extraTitle(props.groupIndex + 1) : t.learn.title(props.groupIndex + 1, props.groupCount)}
        </h1>
        {state.phase === "study" && (
          <span className="text-sm text-muted">
            {t.learn.round(state.round)} · {t.learn.position(state.pos + 1, state.order.length)}
          </span>
        )}
      </header>

      {state.phase === "ask" || !word ? (
        <div className="space-y-3 rounded-2xl border border-border bg-surface p-5">
          {state.wordIds.length === 0 ? (
            <p>{t.learn.empty}</p>
          ) : (
            <>
              <p className="font-medium">{t.learn.askTitle}</p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <button type="button" disabled={busy} onClick={() => dispatch({ type: "repeat" })} className="rounded-xl border border-border px-4 py-2 disabled:opacity-60">
                  {t.learn.askYes}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    // Sınav başlayınca "Geri al" kapanır: sınav kelimeleri planla aynı kalır.
                    undo.close();
                    setQuizWords(state.wordIds.flatMap((id) => byId.get(id) ?? []));
                  }}
                  className="rounded-xl bg-accent px-4 py-2 font-medium text-white disabled:opacity-60"
                  data-testid="de-start-quiz"
                >
                  {t.learn.askNo}
                </button>
              </div>
            </>
          )}
        </div>
      ) : (
        <>
          <div
            role="button"
            tabIndex={0}
            aria-label={t.card.flip}
            aria-disabled={busy}
            onClick={(e) => {
              // Sözlük için dokunulan Almanca cümle kartı çevirmez; "Çok kolay" kaydı sürerken kart beklenir.
              if (busy || (e.target as Element).closest("[data-tappable]")) return;
              dispatch({ type: "flip" });
            }}
            onKeyDown={(e) => {
              if (e.key === " " || e.key === "Enter") {
                e.preventDefault();
                if (!busy) dispatch({ type: "flip" });
              }
            }}
            className="min-h-64 space-y-3 rounded-2xl border border-border bg-surface p-5 text-center"
            data-testid="de-card"
          >
            <p className="text-xs uppercase tracking-wide text-muted">{state.flipped ? t.card.back : t.card.front}</p>
            <p className="text-3xl break-words">
              <ArticleWord word={word} />
            </p>
            <SpeakButton text={speechText(word)} />
            <div className="text-left">
              <GrammarLines word={word} />
            </div>
            {state.flipped ? (
              <div className="border-t border-border pt-3 text-left">
                <MeaningLines word={word} />
              </div>
            ) : (
              <p className="text-sm text-muted">{t.card.tapToFlip}</p>
            )}
          </div>

          {state.flipped && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => dispatch({ type: "rate", knew: false })}
                className="rounded-xl border-2 border-danger px-4 py-2 font-medium text-danger disabled:opacity-60"
              >
                {t.learn.didntKnow}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => dispatch({ type: "rate", knew: true })}
                className="rounded-xl border-2 border-success px-4 py-2 font-medium text-success disabled:opacity-60"
                data-testid="de-knew"
              >
                {t.learn.knew}
              </button>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <button type="button" disabled={busy} onClick={() => dispatch({ type: "prev" })} className="rounded-lg px-2 py-1 text-accent disabled:opacity-60">
              ← {t.learn.prev}
            </button>
            <button type="button" disabled={busy} onClick={() => tooEasy(word)} className="rounded-lg px-2 py-1 text-muted underline">
              {t.learn.tooEasy}
            </button>
            <button type="button" disabled={busy} onClick={() => dispatch({ type: "next" })} className="rounded-lg px-2 py-1 text-accent disabled:opacity-60">
              {t.learn.next} →
            </button>
          </div>
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
        </>
      )}
      {undo.element}
    </section>
  );
}

function DeGroupQuiz({ words, groupIndex, extra, requireArticle, nextHref }: Props) {
  const [items] = useState<QuizItem[]>(() =>
    shuffled(words.flatMap((w) => [{ wordId: w.wordId, direction: "tr_de" as const }, { wordId: w.wordId, direction: "de_tr" as const }])),
  );
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Answered[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [result, setResult] = useState<DeGroupQuizResult | null>(null);
  const byId = new Map(words.map((w) => [w.wordId, w]));
  const current = items[index];
  const answered = answers[index];

  async function save(list: Answered[]) {
    setSaving(true);
    setSaveError(false);
    const res = await submitDeGroupQuizAction({
      groupIndex,
      extra,
      answers: list.map((a) => ({ wordId: a.wordId, direction: a.direction, answer: a.answer, appealed: a.appealed })),
    });
    setSaving(false);
    if (!res) setSaveError(true);
    else setResult(res);
  }

  if (index >= items.length) {
    return (
      <section className="space-y-4" data-testid="de-quiz-result">
        <h1 className="text-xl font-semibold">{t.quiz.resultTitle}</h1>
        {saving && <p>{t.quiz.saving}</p>}
        {saveError && (
          <div className="space-y-2">
            <p role="alert" className="text-danger">
              {t.quiz.saveError}
            </p>
            <button type="button" onClick={() => save(answers)} className="rounded-xl border border-border px-4 py-2">
              {t.quiz.retrySave}
            </button>
          </div>
        )}
        {result && (
          <div className="space-y-2">
            <p className="text-lg">{t.quiz.score(result.correct, result.total, result.percent)}</p>
            <p className="text-success">{result.alreadySaved ? t.quiz.alreadySaved : t.quiz.saved(result.xpGained)}</p>
          </div>
        )}
        <div className="flex flex-col gap-2 sm:flex-row">
          {result && nextHref && !result.planDone && (
            <Link href={nextHref} className="rounded-xl bg-accent px-4 py-2 text-center font-medium text-white">
              {t.quiz.nextGroup}
            </Link>
          )}
          <Link href="/german" className="rounded-xl border border-border px-4 py-2 text-center">
            {t.quiz.toHome}
          </Link>
        </div>
      </section>
    );
  }

  const word = current ? byId.get(current.wordId) : undefined;
  if (!current || !word) return null;

  return (
    <section className="space-y-4">
      <p className="text-sm text-muted">{t.quiz.question(index + 1, items.length)}</p>
      <div className="space-y-2 rounded-2xl border border-border bg-surface p-5">
        <p className="text-sm text-muted">{current.direction === "tr_de" ? t.quiz.trToDe : t.quiz.deToTr}</p>
        <p className="text-2xl" lang={current.direction === "tr_de" ? "tr" : "de"} data-testid="de-quiz-prompt">
          {current.direction === "tr_de" ? word.meanings.map((m) => m.text).join(", ") : <ArticleWord word={word} />}
        </p>
        {current.direction === "tr_de" && word.pos === "noun" && <p className="text-xs text-muted">{t.quiz.articleHint}</p>}
      </div>
      {answered ? (
        <>
          <Feedback
            result={answered.grade.result}
            warning={answered.grade.warning}
            expected={expectedDe(word, current.direction)}
            answer={answered.answer}
            appealed={answered.appealed}
            onAppeal={
              answered.grade.warning === "article_wrong" || answered.grade.warning === "article_missing"
                ? undefined
                : () => setAnswers((list) => list.map((a, i) => (i === index ? { ...a, appealed: true } : a)))
            }
          />
          <NextButton
            label={index + 1 >= items.length ? t.quiz.seeResults : t.quiz.next}
            onNext={() => {
              const next = index + 1;
              setIndex(next);
              if (next >= items.length) void save(answers);
            }}
          />
        </>
      ) : (
        <AnswerForm
          key={index}
          lang={current.direction === "tr_de" ? "de" : "tr"}
          onSubmit={(answer) =>
            setAnswers((list) => [...list, { ...current, answer, grade: gradeDe(word, current.direction, answer, requireArticle), appealed: false }])
          }
        />
      )}
    </section>
  );
}
