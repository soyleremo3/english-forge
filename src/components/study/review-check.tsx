"use client";

import { useEffect, useRef, useState } from "react";
import { TappableText } from "@/components/dictionary/tappable-text";
import { checkAnswersAction } from "@/app/(app)/study/actions";
import { tr } from "@/i18n/tr";
import { aiFailText } from "@/lib/ai-fail-text";
import type { ReviewGrade } from "@/lib/fsrs";
import type { StudyWord } from "@/lib/new-words";
import type { AiVerdict } from "@/lib/study/quiz";
import type { PendingTyped } from "@/lib/study/review-session";

/** Kontrol sonrası bir yazılı cevabın kesin notu (giden kutusuna gider). */
export type CheckedTyped = { wordId: number; answer: string; grade: ReviewGrade; appealed: boolean; aiChecked: boolean };

/**
 * Tekrarın ana turu bitti: bekleyen belirsiz yazılı cevaplar TEK istekte kontrol edilir (SPEC 5.6 madde 4).
 * Kabul edilen → Good, reddedilen → Again ("Aslında doğruydu" ile düzeltilebilir). Hata → sebebi söyleyen mesaj (SPEC 7.1).
 * Not, kullanıcı "Devam" deyince yazılır; kontrol bitmeden FSRS'e bir şey gönderilmez.
 */
export function ReviewCheck({
  pending,
  words,
  onDone,
}: {
  pending: PendingTyped[];
  words: ReadonlyMap<number, StudyWord>;
  onDone: (results: CheckedTyped[]) => void;
}) {
  const [verdicts, setVerdicts] = useState<AiVerdict[] | null | undefined>(undefined);
  const [failReason, setFailReason] = useState<string | null>(null);
  const [appealed, setAppealed] = useState<number[]>([]);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void checkAnswersAction(
      pending.map((p) => ({ wordId: p.wordId, direction: "tr_en", answer: p.answer.trim().slice(0, 100) })),
    )
      .catch(() => ({ ok: false, reason: "unavailable" }) as const)
      .then((res) => {
        if (res.ok) {
          setVerdicts(res.verdicts);
        } else {
          setVerdicts(null);
          setFailReason(res.reason);
        }
      });
  }, [pending]);

  if (verdicts === undefined) {
    return (
      <p role="status" aria-live="polite" className="rounded-2xl border border-border bg-surface p-6 text-center text-muted">
        {tr.ai.checking(pending.length)}
      </p>
    );
  }

  const verdictOf = (wordId: number) => verdicts?.find((v) => v.wordId === wordId);
  const results: CheckedTyped[] = pending.map((p) => {
    const ok = verdictOf(p.wordId)?.accepted === true;
    const isAppealed = !ok && appealed.includes(p.wordId);
    return { wordId: p.wordId, answer: p.answer, grade: ok || isAppealed ? "good" : "again", appealed: isAppealed, aiChecked: verdicts !== null };
  });

  return (
    <section className="space-y-4 rounded-3xl border border-border bg-surface p-6">
      <h2 className="text-lg font-semibold">{tr.ai.reviewCheckTitle}</h2>
      {verdicts === null && (
        <p role="alert" className="rounded-xl border border-warning/50 bg-warning/10 p-3 text-sm">
          {aiFailText(failReason, tr.ai.unsureWrong)}
        </p>
      )}
      <ul className="space-y-2">
        {pending.map((p) => {
          const w = words.get(p.wordId);
          const v = verdictOf(p.wordId);
          const ok = v?.accepted === true;
          const isAppealed = appealed.includes(p.wordId);
          return (
            <li
              key={p.wordId}
              className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 ${
                ok || isAppealed ? "border-success/50 bg-success/10" : "border-danger/50 bg-danger/10"
              }`}
            >
              <span>
                <span className="block font-medium">{w?.tr_meanings[0]}</span>
                <span className="block text-sm">
                  {tr.quiz.yourAnswer(p.answer)}
                  {w && !ok ? (
                    <>
                      {" · "}
                      {tr.quiz.correctLabel}: <TappableText context="quiz">{w.lemma}</TappableText>
                    </>
                  ) : null}
                </span>
                {v && (
                  <span className="mt-1 block text-sm text-muted">
                    {ok ? `✓ ${tr.ai.accepted}` : tr.ai.rejected}
                    {v.note ? `: ${v.note}` : ""}
                  </span>
                )}
              </span>
              {!ok &&
                (isAppealed ? (
                  <span className="text-sm text-success">{tr.quiz.appealed}</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setAppealed((a) => [...a, p.wordId])}
                    className="rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-surface-hover"
                  >
                    {tr.quiz.appeal}
                  </button>
                ))}
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        autoFocus
        onClick={() => onDone(results)}
        className="w-full rounded-xl bg-accent px-5 py-3 font-semibold text-white hover:opacity-90"
      >
        {tr.ai.continue}
      </button>
    </section>
  );
}
