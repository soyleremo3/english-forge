"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { submitCardAction } from "@/app/(app)/ap/actions";
import { CodeBlock } from "@/components/ap/code-block";
import { TappableText } from "@/components/dictionary/tappable-text";
import { tr } from "@/i18n/tr";

const t = tr.ap.cards;

export type CardOutput = { kind: "stdout"; text: string } | { kind: "exception"; name: string } | { kind: "compile" } | null;

export type ReviewCard = {
  id: string;
  unit: number;
  topic: string;
  front: string;
  back_tr: string;
  code?: string[];
  isNew: boolean;
  output: CardOutput;
};

/**
 * AP kavram kartı tekrarı (docs/AP_SPEC.md 4): kartı çevir, "Bilemedim" ya da "Bildim". İngilizce kelime
 * kuyruğundan ayrıdır. Kod bloklarında sözlük kapalı, açıklamada açık.
 */
export function ApCardReview({ cards }: { cards: ReviewCard[] }) {
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const card = cards[index];

  if (cards.length === 0) return <p className="rounded-2xl border border-border bg-surface p-5">{t.empty}</p>;
  if (!card) {
    return (
      <div className="space-y-3 rounded-2xl border border-border bg-surface p-5" data-testid="ap-cards-done">
        <p className="font-semibold">{t.done}</p>
        <Link href="/ap" className="inline-flex min-h-11 items-center rounded-xl border border-border px-5 py-2.5">
          {tr.ap.back}
        </Link>
      </div>
    );
  }

  const grade = (known: boolean) => {
    setError(null);
    startTransition(async () => {
      const res = await submitCardAction({ cardId: card.id, known });
      if (!res) {
        setError(t.saveFailed);
        return;
      }
      setFlipped(false);
      setIndex((i) => i + 1);
    });
  };

  return (
    <article className="space-y-4" data-testid="ap-card" data-card-id={card.id}>
      <div className="flex items-center justify-between text-sm text-muted">
        <span>{t.unit(card.unit, card.topic)}</span>
        <span className="flex items-center gap-2 tabular-nums">
          {card.isNew && <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs text-accent">{t.isNew}</span>}
          {t.progress(index + 1, cards.length)}
        </span>
      </div>
      <div className="min-w-0 space-y-3 rounded-2xl border border-border bg-surface p-5">
        <p data-no-tap className="break-words font-mono text-lg font-semibold">
          {card.front}
        </p>
        {flipped && (
          <div className="space-y-3" data-testid="ap-card-back">
            <TappableText as="p" context="ap">
              {card.back_tr}
            </TappableText>
            {card.code && <CodeBlock lines={card.code} />}
            {card.output?.kind === "stdout" && (
              <div className="space-y-1">
                <p className="text-xs font-medium text-muted">{t.output}</p>
                <CodeBlock lines={card.output.text.split("\n")} testId="code-output" />
              </div>
            )}
            {card.output?.kind === "exception" && <p className="text-sm text-danger">{t.outputException(card.output.name)}</p>}
            {card.output?.kind === "compile" && <p className="text-sm text-danger">{t.outputCompile}</p>}
          </div>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      {flipped ? (
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => grade(false)}
            disabled={pending}
            data-testid="ap-card-again"
            className="min-h-12 rounded-xl bg-danger px-4 font-semibold text-white disabled:opacity-50"
          >
            {t.again}
          </button>
          <button
            type="button"
            onClick={() => grade(true)}
            disabled={pending}
            data-testid="ap-card-good"
            className="min-h-12 rounded-xl bg-success px-4 font-semibold text-white disabled:opacity-50"
          >
            {t.good}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setFlipped(true)}
          data-testid="ap-card-flip"
          className="min-h-12 w-full rounded-xl bg-accent px-4 font-semibold text-white"
        >
          {t.flip}
        </button>
      )}
    </article>
  );
}
