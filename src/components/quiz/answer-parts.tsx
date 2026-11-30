"use client";

import { type ReactNode, useState } from "react";
import { tr } from "@/i18n/tr";

// Yazılı soruların ortak parçaları: cevap formu ve sonuç paneli (SPEC 5.6 renkleri).
// Kelime sınavı (QuizRunner) ve hata alıştırması (ErrorPracticeSession) aynı görünümü kullanır.

export const RESULT_STYLE = {
  correct: "border-success/50 bg-success/10",
  almost: "border-warning/50 bg-warning/10",
  wrong: "border-danger/50 bg-danger/10",
  unsure: "border-accent/50 bg-accent-soft",
} as const;

export type ShownResult = keyof typeof RESULT_STYLE;

type AnswerFormProps = {
  /** Değişince alan sıfırlanır (yeni soru) */
  questionKey: string | number;
  onSubmit: (text: string) => void;
  lang: "en" | "tr";
  placeholder: string;
  /** Uzun cevap (cümle) için çok satırlı alan; Enter gönderir, Shift+Enter yeni satır */
  multiline?: boolean;
};

/** Cevap kutusu + "Kontrol et (Enter)". id="quiz-answer" (testler ve klavye odağı için sabit). */
export function AnswerForm({ questionKey, onSubmit, lang, placeholder, multiline }: AnswerFormProps) {
  const [text, setText] = useState("");
  const submit = () => {
    onSubmit(text);
    setText("");
  };
  const common = {
    id: "quiz-answer",
    autoFocus: true,
    value: text,
    lang,
    autoComplete: "off",
    autoCapitalize: "off",
    autoCorrect: "off",
    spellCheck: false,
    placeholder,
    className: "w-full rounded-xl border border-border bg-surface px-4 py-3 text-lg",
  } as const;
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <label htmlFor="quiz-answer" className="sr-only">
        {tr.quiz.answerLabel}
      </label>
      {multiline ? (
        <textarea
          key={questionKey}
          {...common}
          rows={3}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
        />
      ) : (
        <input key={questionKey} {...common} onChange={(e) => setText(e.target.value)} />
      )}
      <button type="submit" className="w-full rounded-xl bg-accent px-4 py-3 font-semibold text-white hover:opacity-90">
        {tr.quiz.check} <span className="opacity-70">(Enter)</span>
      </button>
    </form>
  );
}

type AnswerResultProps = {
  shown: ShownResult;
  title: string;
  /** Sonuç başlığının altındaki içerik (senin cevabın, doğrusu, açıklama) */
  children?: ReactNode;
  isLast: boolean;
  onNext: () => void;
  /** Verilirse "Aslında doğruydu" düğmesi görünür */
  onAppeal?: () => void;
};

/** Renkli sonuç paneli + "Sonraki / Sonuçları gör (Enter)" ve isteğe bağlı itiraz. */
export function AnswerResult({ shown, title, children, isLast, onNext, onAppeal }: AnswerResultProps) {
  return (
    <div className={`space-y-3 rounded-2xl border p-4 ${RESULT_STYLE[shown]}`} role="status" aria-live="polite">
      <p className="text-lg font-semibold">{title}</p>
      {children}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          autoFocus
          onClick={onNext}
          className="rounded-xl bg-accent px-5 py-2.5 font-semibold text-white hover:opacity-90"
        >
          {isLast ? tr.quiz.seeResults : tr.quiz.next} <span className="opacity-70">(Enter)</span>
        </button>
        {onAppeal && (
          <button
            type="button"
            onClick={onAppeal}
            className="rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-medium hover:bg-surface-hover"
          >
            {tr.quiz.appeal}
          </button>
        )}
      </div>
    </div>
  );
}
