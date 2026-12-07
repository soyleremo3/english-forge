"use client";

import Link from "next/link";
import { useReducer, useRef, useState } from "react";
import { submitDeReviewAction } from "@/app/(app)/german/actions";
import { ArticleWord } from "@/components/de/article-word";
import { AnswerForm, Feedback, NextButton } from "@/components/de/answer";
import { SpeakButton } from "@/components/de/speak-button";
import { GrammarLines, MeaningLines } from "@/components/de/word-details";
import { tr } from "@/i18n/tr";
import { isPassing } from "@/lib/answer-check";
import { type DeGrade, type DeStudyWord, expectedDe, gradeDe, speechText } from "@/lib/de/word";
import type { ReviewGrade } from "@/lib/fsrs";
import { createReviewSession, currentCard, reviewReducer, shouldSubmit } from "@/lib/study/review-session";

const t = tr.german;

// Almanca tekrar (DE_SPEC 5): FSRS. Ön yüz Türkçe anlam, arka yüz Almanca kart. Ana turda her kartın İLK cevabı
// sunucuya gider; "Bilemedim" kartlar ek turda döner (takvimi değiştirmez). Seçilen kartlar yazılı sorulur.

type Payload = { wordId: number; grade: ReviewGrade; typed?: { answer: string; appealed: boolean } };

type Props = {
  cards: DeStudyWord[];
  todayCards: DeStudyWord[];
  relearnIds: number[];
  typedIds: number[];
  overflow: number;
  cap: number;
  fourButtons: boolean;
  requireArticle: boolean;
};

const GRADES_TWO: ReviewGrade[] = ["again", "good"];
const GRADES_FOUR: ReviewGrade[] = ["again", "hard", "good", "easy"];
const GRADE_STYLE: Record<ReviewGrade, string> = {
  again: "border-danger text-danger",
  hard: "border-warning text-warning",
  good: "border-success text-success",
  easy: "border-accent text-accent",
};

export function DeReview({ cards, todayCards, relearnIds, typedIds, overflow, cap, fourButtons, requireArticle }: Props) {
  const [state, dispatch] = useReducer(reviewReducer, undefined, () =>
    createReviewSession(
      cards.map((c) => c.wordId),
      relearnIds,
      typedIds,
    ),
  );
  const [failed, setFailed] = useState<Payload[]>([]);
  const [typed, setTyped] = useState<{ answer: string; grade: DeGrade; appealed: boolean } | null>(null);
  const [done, setDone] = useState(0);
  /** Sunucuya gidip henüz dönmemiş cevaplar: bitiş ekranı bunlar kaydedilince açılır (sayfadan erken çıkılmasın). */
  const [inFlight, setInFlight] = useState(0);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const byId = new Map([...todayCards, ...cards].map((w) => [w.wordId, w]));

  function send(payload: Payload) {
    // Sırayla gönder: aynı kart iki kez işlenmesin.
    setInFlight((n) => n + 1);
    chain.current = chain.current.then(async () => {
      const res = await submitDeReviewAction(payload).catch(() => null);
      if (!res) setFailed((list) => [...list, payload]);
      else setDone((n) => n + 1);
      setInFlight((n) => n - 1);
    });
  }

  function answer(grade: ReviewGrade, typedAnswer?: { answer: string; appealed: boolean }) {
    const id = currentCard(state);
    if (id !== null && shouldSubmit(state)) send({ wordId: id, grade, ...(typedAnswer ? { typed: typedAnswer } : {}) });
    setTyped(null);
    dispatch({ type: "answer", grade });
  }

  async function retry() {
    const list = failed;
    setFailed([]);
    for (const p of list) send(p);
  }

  const id = currentCard(state);
  const word = id === null ? undefined : byId.get(id);
  const isTyped = state.phase === "main" && id !== null && (state.typedIds ?? []).includes(id);

  if (cards.length === 0 && relearnIds.length === 0) {
    return (
      <section className="space-y-3">
        <p>{t.review.noCards}</p>
        <Link href="/german" className="text-accent">
          ← {t.backHome}
        </Link>
      </section>
    );
  }

  return (
    <section className="space-y-4">
      <header className="flex items-baseline justify-between">
        <h1 className="text-xl font-semibold">{t.review.title}</h1>
        {state.phase === "main" && <span className="text-sm text-muted">{t.review.progress(state.pos, state.queue.length)}</span>}
      </header>
      {overflow > 0 && <p className="text-sm text-muted">{t.review.overflow(overflow, cap)}</p>}
      {state.phase === "relearn" && <p className="text-sm text-muted">{t.review.relearn(state.relearn.length)}</p>}
      {failed.length > 0 && (
        <div role="alert" className="space-y-2 text-sm text-danger">
          <p>{t.review.saveError}</p>
          <button type="button" onClick={retry} className="rounded-lg border border-border px-3 py-1 text-foreground">
            {t.review.retrySave(failed.length)}
          </button>
        </div>
      )}

      {(state.phase === "done" || !word) && inFlight > 0 ? (
        <p role="status" className="text-muted">
          {t.quiz.saving}
        </p>
      ) : state.phase === "done" || !word ? (
        <div className="space-y-3 rounded-2xl border border-border bg-surface p-5" data-testid="de-review-done">
          <p className="font-medium">{t.review.done(done)}</p>
          <Link href="/german" className="text-accent">
            ← {t.backHome}
          </Link>
        </div>
      ) : isTyped ? (
        <div className="space-y-3">
          <div className="space-y-1 rounded-2xl border border-border bg-surface p-5">
            <p className="text-sm text-muted">{t.review.typedHint}</p>
            <p className="text-2xl" lang="tr">
              {word.meanings.map((m) => m.text).join(", ")}
            </p>
            {word.pos === "noun" && <p className="text-xs text-muted">{t.quiz.articleHint}</p>}
          </div>
          {typed ? (
            <>
              <Feedback
                result={typed.grade.result}
                warning={typed.grade.warning}
                expected={expectedDe(word, "tr_de")}
                answer={typed.answer}
                appealed={typed.appealed}
                onAppeal={
                  typed.grade.warning === "article_wrong" || typed.grade.warning === "article_missing"
                    ? undefined
                    : () => setTyped({ ...typed, appealed: true })
                }
              />
              <NextButton
                label={t.quiz.next}
                onNext={() =>
                  answer(typed.appealed || isPassing(typed.grade.result) ? "good" : "again", {
                    answer: typed.answer,
                    appealed: typed.appealed,
                  })
                }
              />
            </>
          ) : (
            <AnswerForm
              key={id}
              lang="de"
              onSubmit={(a) => setTyped({ answer: a, grade: gradeDe(word, "tr_de", a, requireArticle), appealed: false })}
            />
          )}
        </div>
      ) : (
        <>
          <div
            role="button"
            tabIndex={0}
            aria-label={t.card.flip}
            onClick={(e) => {
              // Sözlük için dokunulan Almanca cümle kartı çevirmez.
              if ((e.target as Element).closest("[data-tappable]")) return;
              dispatch({ type: "flip" });
            }}
            onKeyDown={(e) => {
              if (e.key === " " || e.key === "Enter") {
                e.preventDefault();
                dispatch({ type: "flip" });
              }
            }}
            className="min-h-56 space-y-3 rounded-2xl border border-border bg-surface p-5 text-center"
            data-testid="de-review-card"
          >
            <p className="text-2xl" lang="tr">
              {word.meanings.map((m) => m.text).join(", ")}
            </p>
            {state.flipped ? (
              <div className="space-y-3 border-t border-border pt-3">
                <p className="text-3xl break-words">
                  <ArticleWord word={word} />
                </p>
                <SpeakButton text={speechText(word)} />
                <div className="space-y-2 text-left">
                  <GrammarLines word={word} />
                  <MeaningLines word={word} />
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted">{t.card.tapToFlip}</p>
            )}
          </div>
          {state.flipped && (
            <div className={`grid gap-2 ${fourButtons ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2"}`}>
              {(fourButtons ? GRADES_FOUR : GRADES_TWO).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => answer(g)}
                  className={`rounded-xl border-2 px-4 py-2 font-medium ${GRADE_STYLE[g]}`}
                  data-testid={`de-grade-${g}`}
                >
                  {fourButtons ? tr.review.fourGrades[g] : tr.review.grades[g]}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
