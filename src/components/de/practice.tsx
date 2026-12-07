"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { startDeExerciseAction, submitDeExerciseAction } from "@/app/(app)/german/actions";
import { ARTICLE_BORDER } from "@/components/de/article-word";
import { AnswerForm, Feedback, NextButton } from "@/components/de/answer";
import { useHydrated } from "@/hooks/use-hydrated";
import { tr } from "@/i18n/tr";
import type { DeExerciseResult, DePracticeKind } from "@/lib/de/de-server";
import { AUX_3SG, type DeExerciseGrade, type DeExerciseItem, encodePerfect, gradeExercise } from "@/lib/de/exercises";
import { DE_AUX, DE_PERSON_LABEL } from "@/lib/de/word";

const t = tr.german;
const ARTICLES = ["der", "die", "das"] as const;

// Almanca alıştırma oturumu (DE_SPEC 6): 10 soru; her cevaptan sonra hemen sonuç, sonda toplu kayıt
// (sunucu soruları kimliğinden yeniden kurup cevapları kendisi kontrol eder).

type Answered = { itemId: string; answer: string; shown: string; grade: DeExerciseGrade };

type Load = { status: "loading" } | { status: "error" } | { status: "not_enough" } | { status: "ready"; attemptId: number; items: DeExerciseItem[] };

export function DePractice({ kind }: { kind: DePracticeKind }) {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [round, setRound] = useState(0);
  const started = useRef(-1);

  useEffect(() => {
    // Geliştirme modunda efekt iki kez çalışır; her tur için tek oturum açılsın.
    if (started.current === round) return;
    started.current = round;
    void startDeExerciseAction(kind).then((res) => {
      if (!res) setLoad({ status: "error" });
      else if (!res.ok) setLoad({ status: "not_enough" });
      else setLoad({ status: "ready", attemptId: res.attemptId, items: res.items });
    });
  }, [kind, round]);

  if (load.status === "loading") return <p>{t.practice.loading}</p>;
  if (load.status === "error" || load.status === "not_enough") {
    return (
      <div className="space-y-3">
        <p role="alert">{load.status === "error" ? t.practice.startError : t.practice.notEnough}</p>
        <Link href="/german" className="text-accent">
          ← {t.backHome}
        </Link>
      </div>
    );
  }
  return (
    <Session
      key={load.attemptId}
      attemptId={load.attemptId}
      items={load.items}
      onAgain={() => {
        setLoad({ status: "loading" });
        setRound((r) => r + 1);
      }}
    />
  );
}

function Session({ attemptId, items, onAgain }: { attemptId: number; items: DeExerciseItem[]; onAgain: () => void }) {
  const [answers, setAnswers] = useState<Answered[]>([]);
  const [index, setIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [result, setResult] = useState<DeExerciseResult | null>(null);
  const item = items[index];
  const answered = answers[index];

  async function save(list: Answered[]) {
    setSaving(true);
    setSaveError(false);
    const res = await submitDeExerciseAction({ attemptId, answers: list.map((a) => ({ itemId: a.itemId, answer: a.answer })) });
    setSaving(false);
    if (!res) setSaveError(true);
    else setResult(res);
  }

  function submit(answer: string, shown = answer) {
    if (!item) return;
    setAnswers((list) => [...list, { itemId: item.id, answer, shown, grade: gradeExercise(item, answer) }]);
  }

  if (!item) {
    const wrong = result?.results.filter((r) => r.result === "wrong") ?? [];
    return (
      <section className="space-y-4" data-testid="de-practice-result">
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
            <p className="text-2xl font-semibold">{t.practice.result(result.correct, result.total)}</p>
            <p className="text-success">{result.alreadySaved ? t.quiz.alreadySaved : t.quiz.saved(result.xpGained)}</p>
            {wrong.length === 0 ? (
              <p>{t.practice.noWrong}</p>
            ) : (
              <div className="space-y-1">
                <p className="font-medium">{t.practice.wrongList}</p>
                <ul className="space-y-1 text-sm">
                  {wrong.map((w) => {
                    const a = answers.find((x) => x.itemId === w.itemId);
                    return (
                      <li key={w.itemId}>
                        <span className="text-danger line-through">{a?.shown || "—"}</span>{" "}
                        <span lang="de" className="font-medium">
                          {w.expected}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        )}
        <div className="flex flex-col gap-2 sm:flex-row">
          {result && (
            <button type="button" onClick={onAgain} className="rounded-xl bg-accent px-4 py-2 font-medium text-white">
              {t.practice.againButton}
            </button>
          )}
          <Link href="/german" className="rounded-xl border border-border px-4 py-2 text-center">
            {t.quiz.toHome}
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-4">
      <p className="text-sm text-muted">{t.quiz.question(index + 1, items.length)}</p>
      <Prompt item={item} />
      {answered ? (
        <>
          <Feedback result={answered.grade.result} warning={answered.grade.warning} expected={answered.grade.expected} answer={answered.shown} />
          <NextButton
            label={index + 1 >= items.length ? t.quiz.seeResults : t.quiz.next}
            onNext={() => {
              const next = index + 1;
              setIndex(next);
              if (next >= items.length) void save(answers);
            }}
          />
        </>
      ) : item.type === "article" ? (
        <ArticleButtons onPick={(a) => submit(a)} />
      ) : item.type === "perfect" ? (
        <PerfectForm key={item.id} onSubmit={(aux, participle) => submit(encodePerfect(aux, participle), `${AUX_3SG[aux]} ${participle}`)} />
      ) : (
        <AnswerForm key={item.id} lang="de" prefix={item.type === "plural" ? "die" : undefined} onSubmit={(a) => submit(a)} />
      )}
    </section>
  );
}

function Prompt({ item }: { item: DeExerciseItem }) {
  const text =
    item.type === "article"
      ? item.lemma
      : item.type === "plural"
        ? t.practice.pluralPrompt(item.article, item.lemma)
        : item.type === "present"
          ? t.practice.presentPrompt(DE_PERSON_LABEL[item.person], item.infinitive)
          : item.type === "perfect"
            ? t.practice.perfectPrompt(item.infinitive)
            : t.practice.reviewPrompt(item.meaning);
  return (
    <div className="space-y-1 rounded-2xl border border-border bg-surface p-5 text-center">
      {item.type === "article" && <p className="text-sm text-muted">{t.practice.articlePrompt}</p>}
      <p className="text-3xl break-words" lang={item.type === "review" ? "tr" : "de"} data-testid="de-practice-prompt">
        {text}
      </p>
      {item.type === "review" && item.noun && <p className="text-xs text-muted">{t.quiz.articleHint}</p>}
    </div>
  );
}

function ArticleButtons({ onPick }: { onPick: (article: string) => void }) {
  const hydrated = useHydrated();
  return (
    <div className="grid grid-cols-3 gap-2">
      {ARTICLES.map((a) => (
        <button
          key={a}
          type="button"
          disabled={!hydrated}
          onClick={() => onPick(a)}
          className={`rounded-xl border-2 px-2 py-3 text-lg font-semibold ${ARTICLE_BORDER[a]}`}
          aria-label={t.articleNames[a]}
          data-testid={`de-article-${a}`}
        >
          {a}
        </button>
      ))}
    </div>
  );
}

function PerfectForm({ onSubmit }: { onSubmit: (aux: "haben" | "sein", participle: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const hydrated = useHydrated();
  return (
    <form
      ref={formRef}
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const aux = new FormData(e.currentTarget).get("aux");
        onSubmit(aux === "sein" ? "sein" : "haben", ref.current?.value ?? "");
      }}
    >
      <fieldset className="space-y-1">
        <legend className="text-sm text-muted">{t.practice.auxLabel}</legend>
        <div className="flex gap-2">
          {DE_AUX.map((aux, i) => (
            <label key={aux} className="flex-1 cursor-pointer rounded-xl border border-border px-3 py-2 text-center has-[:checked]:border-accent has-[:checked]:bg-accent-soft">
              <input type="radio" name="aux" value={aux} defaultChecked={i === 0} className="sr-only" data-testid={`de-aux-${aux}`} />
              <span lang="de">{AUX_3SG[aux]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block text-sm text-muted" htmlFor="de-participle">
        {t.practice.participleLabel}
      </label>
      <input
        id="de-participle"
        ref={ref}
        lang="de"
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        className="w-full rounded-xl border border-border bg-background px-3 py-2 text-lg"
        data-testid="de-answer"
      />
      <button type="submit" disabled={!hydrated} className="w-full rounded-xl bg-accent px-4 py-2 font-medium text-white disabled:opacity-60">
        {t.quiz.check}
      </button>
    </form>
  );
}
