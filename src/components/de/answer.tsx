"use client";

import { useEffect, useRef } from "react";
import { useHydrated } from "@/hooks/use-hydrated";
import { tr } from "@/i18n/tr";

const t = tr.german.quiz;

// Almanca yazılı cevap formu ve sonuç paneli (grup sınavı, yazılı tekrar, alıştırmalar).
// Alan kontrolsüz (ref): telefonda sayfa tam yüklenmeden yazılan metin kaybolmasın.

export function AnswerForm({
  onSubmit,
  lang,
  prefix,
  label = t.answerLabel,
}: {
  onSubmit: (answer: string) => void;
  lang: "de" | "tr";
  /** Alanın önünde sabit metin (ör. çoğulda "die") */
  prefix?: string;
  label?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const hydrated = useHydrated();
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(ref.current?.value ?? "");
      }}
    >
      <label className="block text-sm text-muted" htmlFor="de-answer">
        {label}
      </label>
      <div className="flex items-center gap-2">
        {prefix && (
          <span lang="de" className="font-medium">
            {prefix}
          </span>
        )}
        <input
          id="de-answer"
          ref={ref}
          name="answer"
          lang={lang}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          className="min-w-0 flex-1 rounded-xl border border-border bg-background px-3 py-2 text-lg"
          data-testid="de-answer"
        />
      </div>
      <button
        type="submit"
        disabled={!hydrated}
        className="w-full rounded-xl bg-accent px-4 py-2 font-medium text-white disabled:opacity-60"
      >
        {t.check}
      </button>
    </form>
  );
}

export type FeedbackProps = {
  result: "correct" | "almost" | "wrong";
  warning?: string;
  expected: string;
  answer: string;
  appealed?: boolean;
  onAppeal?: () => void;
};

const RESULT_STYLE = {
  correct: "border-success text-success",
  almost: "border-warning text-warning",
  wrong: "border-danger text-danger",
} as const;

export function Feedback({ result, warning, expected, answer, appealed, onAppeal }: FeedbackProps) {
  const shown = appealed ? "correct" : result;
  const warningText = warning && warning in t.warnings ? t.warnings[warning as keyof typeof t.warnings] : null;
  return (
    <div className={`space-y-1 rounded-xl border-2 p-3 ${RESULT_STYLE[shown]}`} role="status" data-testid="de-feedback" data-result={shown}>
      <p className="font-semibold">{appealed ? t.appealed : t[result]}</p>
      {warningText && !appealed && <p className="text-sm">{warningText}</p>}
      {result !== "correct" && (
        <div className="space-y-0.5 text-sm text-foreground">
          <p>{t.yourAnswer(answer)}</p>
          <p>
            {t.correctLabel}: <span lang="de" className="font-medium">{expected}</span>
          </p>
        </div>
      )}
      {onAppeal && !appealed && result === "wrong" && (
        <button type="button" onClick={onAppeal} className="text-sm text-accent underline">
          {t.appeal}
        </button>
      )}
    </div>
  );
}

/** Sonuç panelinden sonraki "Sonraki" düğmesi: Enter ile de çalışır. */
export function NextButton({ onNext, label }: { onNext: () => void; label: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <button ref={ref} type="button" onClick={onNext} className="w-full rounded-xl bg-accent px-4 py-2 font-medium text-white">
      {label}
    </button>
  );
}
