"use client";

import { type ReactNode, useRef } from "react";
import { TappableText } from "@/components/dictionary/tappable-text";
import { AnswerForm, AnswerResult } from "@/components/quiz/answer-parts";
import { useHotkeys } from "@/hooks/use-hotkeys";
import { useKeepInView } from "@/hooks/use-keep-in-view";
import { tr } from "@/i18n/tr";
import type { StudyWord } from "@/lib/new-words";
import { expectedAnswer, type QuizAnswer, type QuizItem } from "@/lib/study/quiz";

type Props = {
  items: QuizItem[];
  words: ReadonlyMap<number, StudyWord>;
  index: number;
  /** Bu sorunun cevabı verilmişse geri bildirim gösterilir */
  answer: QuizAnswer | undefined;
  allowAppeal: boolean;
  /** "Soru 1/1" sayacını gizle (tekrardaki tek yazılı soru) */
  hideCounter?: boolean;
  /** Belirsiz cevap metni (tekrarda farklı) */
  unsureText?: string;
  onSubmit: (text: string) => void;
  onAppeal: () => void;
  onNext: () => void;
  /** Cevaptan sonra sonuç panelinin altında (ör. "Çok kolay, bir daha sorma") */
  extra?: ReactNode;
};

// Tek soru: yazılı cevap → anında geri bildirim (doğru / neredeyse / yanlış, yanlışsa doğrusu) → Enter ile sonraki.
export function QuizRunner({
  items,
  words,
  index,
  answer,
  allowAppeal,
  hideCounter,
  unsureText,
  onSubmit,
  onAppeal,
  onNext,
  extra,
}: Props) {
  const item = items[index];
  const word = item ? words.get(item.wordId) : undefined;
  const sectionRef = useRef<HTMLElement>(null);
  // Telefon klavyesi açıkken soru ve cevap kutusu görünür kalsın.
  useKeepInView(sectionRef, answer === undefined);

  useHotkeys([{ key: "Enter", handler: onNext, inButtons: false }], answer !== undefined);

  if (!item || !word) return null;
  const pos = word.pos ? (tr.pos[word.pos] ?? word.pos) : null;
  const trToEn = item.direction === "tr_en";
  const shown = answer?.appealed ? "correct" : answer?.result;

  return (
    <section ref={sectionRef} className="space-y-4">
      {!hideCounter && <p className="text-sm text-muted tabular-nums">{tr.quiz.question(index + 1, items.length)}</p>}

      <div className="rounded-3xl border border-border bg-surface p-6 text-center">
        <p className="text-xs font-medium tracking-wide text-muted uppercase">
          {trToEn ? tr.quiz.trToEn : tr.quiz.enToTr}
        </p>
        {trToEn ? (
          <p className="mt-3 text-3xl font-semibold" data-testid="quiz-prompt">
            {word.tr_meanings.join(" · ")}
          </p>
        ) : (
          // Soru kelimesi cevaptan önce kapalı: anlamı cevabı ele verir (SPEC 5.10).
          <TappableText
            as="p"
            context="quiz"
            disabled={answer === undefined}
            className="mt-3 text-3xl font-semibold"
            data-testid="quiz-prompt"
          >
            {word.lemma}
          </TappableText>
        )}
        {pos && <p className="mt-2 text-sm text-muted">{pos}</p>}
      </div>

      {answer === undefined ? (
        <AnswerForm
          questionKey={index}
          onSubmit={onSubmit}
          lang={trToEn ? "en" : "tr"}
          placeholder={trToEn ? tr.quiz.answerPlaceholderEn : tr.quiz.answerPlaceholderTr}
        />
      ) : (
        <AnswerResult
          shown={shown ?? "wrong"}
          title={
            answer.appealed
              ? tr.quiz.appealed
              : shown === "correct"
                ? tr.quiz.correct
                : shown === "almost"
                  ? tr.quiz.almost
                  : shown === "unsure"
                    ? (unsureText ?? tr.ai.unsure)
                    : tr.quiz.wrong
          }
          isLast={index + 1 >= items.length}
          onNext={onNext}
          onAppeal={
            allowAppeal && (answer.result === "wrong" || answer.result === "unsure") && !answer.appealed ? onAppeal : undefined
          }
        >
          {shown !== "correct" || answer.appealed ? (
            <>
              <p className="text-sm">{tr.quiz.yourAnswer(answer.answer)}</p>
              <p className="text-sm font-medium">
                {tr.quiz.correctLabel}:{" "}
                {trToEn ? (
                  <TappableText context="quiz">{expectedAnswer(word, item.direction)}</TappableText>
                ) : (
                  expectedAnswer(word, item.direction)
                )}
              </p>
            </>
          ) : null}
        </AnswerResult>
      )}
      {answer !== undefined && extra}
    </section>
  );
}
