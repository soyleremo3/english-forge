"use client";

import { type ReactNode, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { TappableText } from "@/components/dictionary/tappable-text";
import { checkAnswersAction, tooEasyAction, undoTooEasyAction } from "@/app/(app)/study/actions";
import { QuizRunner } from "@/components/quiz/quiz-runner";
import { TooEasyButton } from "@/components/study/too-easy-button";
import { useUndoToast } from "@/components/ui/undo-toast";
import { firstRetry, MAX_RETRY_ROUNDS, nextRetry } from "@/lib/study/quiz-retry";
import { tr } from "@/i18n/tr";
import { aiFailText } from "@/lib/ai-fail-text";
import type { StudyWord } from "@/lib/new-words";
import {
  applyAiVerdicts,
  buildQuizItems,
  expectedAnswer,
  gradeAnswer,
  type QuizAnswer,
  type QuizDirectionSetting,
  type QuizItem,
  type QuizScore,
  scoreQuiz,
  unsureAnswers,
} from "@/lib/study/quiz";
import { type QuizProgress, type QuizSavedSummary, useStudyStore, useStudyStoreHydrated } from "@/stores/study-store";

// Ortak yazılı sınav bileşeni (SPEC 5.3, 5.4, 5.6): grup sınavı, mini sınav ve günlük test bunu kullanır.
// Soru → anında geri bildirim → Enter; yanlışta "Aslında doğruydu"; sonuç ekranında kaydetmeden önce itiraz;
// ilerleme localStorage'da (sayfa yenilense kaldığı yerden devam eder).

export type QuizSessionProps = {
  /** localStorage anahtarı ("<tarih>:..." ile başlamalı) */
  storageKey: string;
  words: StudyWord[];
  /** Soru sırası/yönü; verilmezse kelimelerden karışık üretilir */
  directionSetting: QuizDirectionSetting;
  allowAppeal: boolean;
  /**
   * Yapay zekâ açık: eşleşmeyen cevap "belirsiz" olur ve sınav sonunda hepsi TEK istekte kontrol edilir
   * (SPEC 5.6 madde 4). Kontrol bitmeden "Kaydet" çıkmaz. Yalnızca kaydedilen sınavlarda (onSave) geçerli.
   */
  aiCheck?: boolean;
  /** Sınav sunucuda zaten kaydedilmiş (başka cihaz / temizlenmiş tarayıcı) */
  completed?: boolean;
  /** Kaydetme; verilmezse sonuç kaydedilmez (mini sınav) */
  onSave?: (answers: QuizAnswer[]) => Promise<QuizSavedSummary | null>;
  /** Kayıttan sonra (ya da kaydedilmeyen sınav bitince) gösterilecek bölüm */
  renderDone: (args: { saved: QuizSavedSummary | undefined; score: QuizScore; answers: QuizAnswer[] }) => ReactNode;
  /** Sunucuda kayıtlı ama bu cihazda sonuç yokken gösterilecek bölüm */
  renderAlreadyCompleted?: () => ReactNode;
  /** Cevaptan sonra "Çok kolay, bir daha sorma" düğmesi (grup sınavı, günlük test; SPEC 5.2b) */
  tooEasy?: boolean;
};

export function QuizSession(props: QuizSessionProps) {
  const hydrated = useStudyStoreHydrated();
  if (!hydrated) return <p className="text-muted">{tr.quiz.loading}</p>;
  return <QuizSessionInner {...props} />;
}

function isProgressValid(p: QuizProgress | undefined, wordIds: readonly number[]): p is QuizProgress {
  if (!p) return false;
  const ids = p.items.map((i) => i.wordId).sort((a, b) => a - b);
  const expected = [...wordIds].sort((a, b) => a - b);
  return ids.length === expected.length && ids.every((id, i) => id === expected[i]);
}

function answerFor(item: QuizItem, word: StudyWord, text: string, aiEnabled: boolean): QuizAnswer {
  return {
    wordId: item.wordId,
    direction: item.direction,
    answer: text,
    result: gradeAnswer(word, item.direction, text, { aiEnabled }),
    appealed: false,
  };
}

function QuizSessionInner({
  storageKey,
  words,
  directionSetting,
  allowAppeal,
  aiCheck: aiCheckProp = false,
  completed = false,
  onSave,
  renderDone,
  renderAlreadyCompleted,
  tooEasy: tooEasyEnabled = false,
}: QuizSessionProps) {
  const byId = useMemo(() => new Map(words.map((w) => [w.wordId, w])), [words]);
  const wordIds = useMemo(() => words.map((w) => w.wordId), [words]);

  const stored = useStudyStore((s) => s.quizzes[storageKey]);
  const setQuiz = useStudyStore((s) => s.setQuiz);
  const [initial] = useState<QuizProgress>(() => ({
    items: buildQuizItems(wordIds, directionSetting),
    index: 0,
    answers: [],
    phase: "question",
  }));
  const progress = isProgressValid(stored, wordIds) ? stored : initial;
  const update = (next: QuizProgress) => setQuiz(storageKey, next);

  const aiCheck = aiCheckProp && onSave !== undefined;
  const [saving, startSaving] = useTransition();
  const toast = useUndoToast();
  const [tooEasyError, setTooEasyError] = useState<string | null>(null);

  /**
   * Ana tur (ve toplu kontrol) bittikten sonraki faz: kaydedilen sınavlarda yanlışlar varsa oturum sonu tekrar
   * (SPEC 5.3, 5.4), yoksa sonuç ekranı. Mini sınav (onSave yok) ek tur açmaz.
   */
  const afterMain = (p: QuizProgress): QuizProgress => {
    const retry = onSave ? firstRetry(p.items, p.answers, new Set(p.tooEasy ?? [])) : null;
    return retry ? { ...p, phase: "retry", retry } : { ...p, phase: "result", retry: undefined };
  };

  /** "Çok kolay" listesini günceller (en güncel kayıt üzerine). */
  const setTooEasyIds = (change: (ids: number[]) => number[]) => {
    const latest = useStudyStore.getState().quizzes[storageKey] ?? progress;
    setQuiz(storageKey, { ...latest, tooEasy: change(latest.tooEasy ?? []) });
  };

  /**
   * "Çok kolay, bir daha sorma" (SPEC 5.2b): kelime known olur; cevap ve puan olduğu gibi kalır, kaydederken
   * FSRS'e işlenmez ve oturum sonu tekrara girmez. "Geri al" önceki durumuna döndürür.
   */
  const markTooEasy = (wordId: number) => {
    const lemma = byId.get(wordId)?.lemma ?? "";
    setTooEasyError(null);
    setTooEasyIds((ids) => [...new Set([...ids, wordId])]);
    void (async () => {
      const res = await tooEasyAction(wordId).catch(() => ({ ok: false }));
      if (!res.ok) {
        setTooEasyIds((ids) => ids.filter((x) => x !== wordId));
        setTooEasyError(tr.tooEasy.error);
        return;
      }
      toast.show(tr.tooEasy.done(lemma), () => {
        setTooEasyIds((ids) => ids.filter((x) => x !== wordId));
        void undoTooEasyAction(wordId)
          .catch(() => ({ ok: false }))
          .then((undo) => {
            if (!undo.ok) setTooEasyError(tr.tooEasy.undoError);
          });
      });
    })();
  };

  // Toplu kontrol: "checking" fazında bir kez çalışır (sayfa yenilenirse yeniden tetiklenir).
  const checkStarted = useRef(false);
  useEffect(() => {
    if (progress.phase !== "checking" || checkStarted.current) return;
    checkStarted.current = true;
    const pending = unsureAnswers(progress.answers);
    void (async () => {
      const res =
        pending.length === 0
          ? ({ ok: true, verdicts: [] } as const)
          : await checkAnswersAction(
              pending.map((a) => ({ wordId: a.wordId, direction: a.direction, answer: a.answer.trim().slice(0, 100) })),
            ).catch(() => ({ ok: false, reason: "unavailable" }) as const);
      const latest = useStudyStore.getState().quizzes[storageKey] ?? progress;
      setQuiz(
        storageKey,
        afterMain({
          ...latest,
          answers: applyAiVerdicts(latest.answers, res.ok ? res.verdicts : null),
          aiError: res.ok ? undefined : res.reason === "invalid" ? "unavailable" : res.reason,
        }),
      );
      checkStarted.current = false;
    })();
    // afterMain yalnızca onSave'e bakar; kontrol fazı başına bir kez çalışması yeterli.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progress, setQuiz, storageKey]);
  const [saveError, setSaveError] = useState(false);
  const score = scoreQuiz(progress.answers);

  if (completed && progress.phase !== "saved" && renderAlreadyCompleted) return <>{renderAlreadyCompleted()}</>;

  if (progress.phase === "question" || progress.phase === "feedback") {
    const item = progress.items[progress.index];
    return (
      <QuizRunner
        items={progress.items}
        words={byId}
        index={progress.index}
        answer={progress.answers[progress.index]}
        allowAppeal={allowAppeal}
        onSubmit={(text) => {
          const word = item && byId.get(item.wordId);
          if (!item || !word) return;
          update({ ...progress, answers: [...progress.answers, answerFor(item, word, text, aiCheck)], phase: "feedback" });
        }}
        onAppeal={() =>
          update({ ...progress, answers: progress.answers.map((a, i) => (i === progress.index ? { ...a, appealed: true } : a)) })
        }
        onNext={() =>
          update(
            progress.index + 1 < progress.items.length
              ? { ...progress, index: progress.index + 1, phase: "question" }
              : !onSave
                ? { ...progress, phase: "saved" }
                : aiCheck && unsureAnswers(progress.answers).length > 0
                  ? { ...progress, phase: "checking" }
                  : afterMain(progress),
          )
        }
        extra={
          tooEasyEnabled && item ? (
            <>
              {(progress.tooEasy ?? []).includes(item.wordId) ? (
                <p className="text-sm text-muted" role="status">
                  {tr.tooEasy.done(byId.get(item.wordId)?.lemma ?? "")}
                </p>
              ) : (
                <TooEasyButton onClick={() => markTooEasy(item.wordId)} />
              )}
              {tooEasyError && (
                <p role="alert" className="text-sm text-danger">
                  {tooEasyError}
                </p>
              )}
              {toast.element}
            </>
          ) : undefined
        }
      />
    );
  }

  if (progress.phase === "retry" && progress.retry) {
    const retry = progress.retry;
    const item = retry.items[retry.index];
    const setRetry = (next: typeof retry) => update({ ...progress, retry: next });
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-accent-soft px-4 py-3 text-sm">
          <span className="font-medium">{tr.quiz.retryRound(retry.round, MAX_RETRY_ROUNDS)}</span>
          <button
            type="button"
            onClick={() => update({ ...progress, phase: "result", retry: undefined })}
            className="min-h-10 rounded-lg border border-border px-3 font-medium hover:bg-surface-hover"
          >
            {tr.quiz.retrySkip}
          </button>
        </div>
        <p className="text-sm text-muted">{tr.quiz.retryRoundHint}</p>
        <QuizRunner
          key={`retry:${retry.round}`}
          items={retry.items}
          words={byId}
          index={retry.index}
          answer={retry.answers[retry.index]}
          allowAppeal={false}
          onSubmit={(text) => {
            const word = item && byId.get(item.wordId);
            if (!item || !word) return;
            // Ek tur cevabı yalnızca yerelde puanlanır (yapay zekâya ve sunucuya gitmez).
            setRetry({ ...retry, answers: [...retry.answers, answerFor(item, word, text, false)] });
          }}
          onAppeal={() => undefined}
          onNext={() => {
            if (retry.answers[retry.index] === undefined) return;
            if (retry.index + 1 < retry.items.length) {
              setRetry({ ...retry, index: retry.index + 1 });
              return;
            }
            const next = nextRetry(retry, new Set(progress.tooEasy ?? []));
            update(next ? { ...progress, retry: next } : { ...progress, phase: "result", retry: undefined });
          }}
        />
      </div>
    );
  }

  if (progress.phase === "checking") {
    return (
      <p role="status" aria-live="polite" className="rounded-2xl border border-border bg-surface p-6 text-center text-muted">
        {tr.ai.checking(unsureAnswers(progress.answers).length)}
      </p>
    );
  }

  const save = () => {
    if (!onSave) return;
    setSaveError(false);
    startSaving(async () => {
      const saved = await onSave(progress.answers);
      if (!saved) {
        setSaveError(true);
        return;
      }
      update({ ...progress, phase: "saved", saved });
    });
  };

  const wrongAnswers = progress.answers.filter((a) => a.result === "wrong" || a.result === "unsure");
  const aiAccepted = progress.answers.filter((a) => a.ai?.accepted);
  const canAppeal = progress.phase === "result" && allowAppeal;

  return (
    <section className="space-y-5">
      <div className="rounded-3xl border border-border bg-surface p-6 text-center">
        <h2 className="text-sm font-medium text-muted">{tr.quiz.resultTitle}</h2>
        <p className="mt-2 text-3xl font-semibold tabular-nums">{score.percent}%</p>
        <p className="mt-1 text-muted tabular-nums">{tr.quiz.score(score.correct, score.total, score.percent)}</p>
      </div>

      {progress.aiError && (
        <p role="alert" className="rounded-xl border border-warning/50 bg-warning/10 p-3 text-sm">
          {aiFailText(progress.aiError, tr.ai.unsureWrong)}
        </p>
      )}

      {aiAccepted.length > 0 && (
        <div className="space-y-2">
          <h3 className="font-semibold">{tr.ai.acceptedList}</h3>
          <ul className="space-y-2">
            {aiAccepted.map((a) => {
              const w = byId.get(a.wordId);
              if (!w) return null;
              return (
                <li key={a.wordId} className="rounded-xl border border-success/50 bg-success/10 p-3">
                  <span className="block font-medium">
                    {a.direction === "tr_en" ? w.tr_meanings[0] : <TappableText context="quiz">{w.lemma}</TappableText>}
                  </span>
                  <span className="block text-sm">
                    {tr.quiz.yourAnswer(a.answer)} · <span className="text-success">✓ {tr.ai.accepted}</span>
                  </span>
                  {a.ai?.note && <span className="mt-1 block text-sm text-muted">{a.ai.note}</span>}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="space-y-2">
        <h3 className="font-semibold">{tr.quiz.wrongList}</h3>
        {wrongAnswers.length === 0 ? (
          <p className="text-muted">{tr.quiz.noWrong}</p>
        ) : (
          <ul className="space-y-2">
            {wrongAnswers.map((a) => {
              const w = byId.get(a.wordId);
              if (!w) return null;
              return (
                <li key={a.wordId} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3">
                  <span>
                    <span className="block font-medium">
                      {a.direction === "tr_en" ? w.tr_meanings[0] : <TappableText context="quiz">{w.lemma}</TappableText>}
                    </span>
                    <span className="block text-sm text-muted">
                      {tr.quiz.yourAnswer(a.answer)} · {tr.quiz.correctLabel}:{" "}
                      {a.direction === "tr_en" ? (
                        <TappableText context="quiz">{expectedAnswer(w, a.direction)}</TappableText>
                      ) : (
                        expectedAnswer(w, a.direction)
                      )}
                    </span>
                    {a.ai && !a.ai.accepted && (
                      <span className="mt-1 block text-sm text-muted">
                        {tr.ai.rejected}
                        {a.ai.note ? `: ${a.ai.note}` : ""}
                      </span>
                    )}
                  </span>
                  {a.appealed ? (
                    <span className="text-sm text-success">{tr.quiz.appealed}</span>
                  ) : (
                    canAppeal && (
                      <button
                        type="button"
                        onClick={() =>
                          update({ ...progress, answers: progress.answers.map((x) => (x === a ? { ...x, appealed: true } : x)) })
                        }
                        className="rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-surface-hover"
                      >
                        {tr.quiz.appeal}
                      </button>
                    )
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {progress.phase === "result" ? (
        <div className="space-y-2">
          <button
            type="button"
            onClick={save}
            disabled={saving}
            autoFocus
            className="w-full rounded-xl bg-accent px-5 py-3 font-semibold text-white hover:opacity-90 disabled:opacity-60"
          >
            {saving ? tr.quiz.saving : tr.quiz.save}
          </button>
          {saveError && (
            <p role="alert" className="text-sm text-danger">
              {tr.quiz.saveError}
            </p>
          )}
        </div>
      ) : (
        renderDone({ saved: progress.saved, score, answers: progress.answers })
      )}
    </section>
  );
}
