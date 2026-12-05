"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { type QuickCheckSaveResult, saveQuickCheckAction } from "@/app/(app)/quick-check/actions";
import { useHydrated } from "@/hooks/use-hydrated";
import { tr } from "@/i18n/tr";
import type { QuickCheckWord } from "@/lib/quick-check-server";

const t = tr.tooEasy.quick;

type Done = Extract<QuickCheckSaveResult, { ok: true }>;

/** Hızlı kontrol listesi (SPEC 5.2a): seviye tespiti satırlarıyla aynı; varsayılan "Bilmiyorum", tek "Kaydet". */
export function QuickCheckBoard({ initialWords }: { initialWords: QuickCheckWord[] }) {
  const hydrated = useHydrated();
  const [words, setWords] = useState(initialWords);
  const [known, setKnown] = useState<Set<number>>(new Set());
  const [result, setResult] = useState<Done | null>(null);
  const [error, setError] = useState(false);
  const [pending, startTransition] = useTransition();

  const choose = (id: number, isKnown: boolean) =>
    setKnown((prev) => {
      const next = new Set(prev);
      if (isKnown) next.add(id);
      else next.delete(id);
      return next;
    });

  const save = () => {
    setError(false);
    startTransition(async () => {
      const res = await saveQuickCheckAction({ shown: words.map((w) => w.id), known: [...known] }).catch(
        () => ({ ok: false }) as const,
      );
      if (!res.ok) {
        setError(true);
        return;
      }
      setResult(res);
    });
  };

  const more = () => {
    if (!result) return;
    setWords(result.nextWords);
    setKnown(new Set());
    setResult(null);
    window.scrollTo({ top: 0 });
  };

  if (result) {
    return (
      <section className="space-y-4 rounded-3xl border border-border bg-surface p-6 text-center" role="status" data-testid="quick-check-result">
        <p className="text-lg font-semibold">{t.saved(result.known, result.total)}</p>
        {result.next === "stop" && <p className="text-sm text-muted">{t.stop}</p>}
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
          {result.next === "more" && result.nextWords.length > 0 && (
            <button
              type="button"
              onClick={more}
              className="min-h-12 rounded-xl bg-accent px-5 font-semibold text-white hover:opacity-90"
            >
              {t.more(result.nextWords.length)}
            </button>
          )}
          <Link
            href="/"
            className="inline-flex min-h-12 items-center justify-center rounded-xl border border-border px-5 font-medium hover:bg-surface-hover"
          >
            {t.toToday}
          </Link>
        </div>
      </section>
    );
  }

  const bulk = (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        onClick={() => setKnown(new Set(words.map((w) => w.id)))}
        className="min-h-12 rounded-xl border border-border bg-surface px-3 py-2 font-medium hover:bg-surface-hover"
      >
        {tr.placement.allKnown}
      </button>
      <button
        type="button"
        onClick={() => setKnown(new Set())}
        className="min-h-12 rounded-xl border border-border bg-surface px-3 py-2 font-medium hover:bg-surface-hover"
      >
        {tr.placement.allUnknown}
      </button>
    </div>
  );

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted tabular-nums" aria-live="polite">
        {tr.placement.knownCount(known.size)}
      </p>
      {bulk}
      <ul className="divide-y divide-border rounded-2xl border border-border bg-surface" data-testid="quick-check-list">
        {words.map((w) => {
          const isKnown = known.has(w.id);
          return (
            <li key={w.id} className="flex items-center gap-3 p-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold break-words" lang="en">
                  {w.lemma}
                  {w.pos && <span className="ml-2 text-xs font-normal text-muted">{tr.pos[w.pos] ?? w.pos}</span>}
                </p>
                <p className="truncate text-sm text-muted">{w.tr_meanings.join(", ")}</p>
              </div>
              <div className="flex shrink-0 gap-2" role="group" aria-label={w.lemma}>
                <button
                  type="button"
                  aria-pressed={isKnown}
                  onClick={() => choose(w.id, true)}
                  className={`min-h-12 min-w-[5.5rem] rounded-xl px-3 text-sm font-semibold ${
                    isKnown ? "bg-success text-white" : "border border-border bg-surface text-foreground hover:bg-surface-hover"
                  }`}
                >
                  {tr.placement.know}
                </button>
                <button
                  type="button"
                  aria-pressed={!isKnown}
                  onClick={() => choose(w.id, false)}
                  className={`min-h-12 min-w-[5.5rem] rounded-xl px-3 text-sm font-semibold ${
                    !isKnown ? "bg-foreground text-background" : "border border-border bg-surface text-foreground hover:bg-surface-hover"
                  }`}
                >
                  {tr.placement.dontKnow}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {bulk}
      {error && (
        <p role="alert" className="rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">
          {t.error}
        </p>
      )}
      <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 -mx-4 border-t border-border bg-background/95 px-4 py-3 backdrop-blur md:bottom-0 md:mx-0 md:border-0 md:px-0">
        <button
          type="button"
          disabled={pending || !hydrated}
          onClick={save}
          className="min-h-12 w-full rounded-xl bg-accent px-4 font-semibold text-white hover:opacity-90 disabled:opacity-60"
        >
          {pending ? t.saving : t.save}
        </button>
      </div>
    </div>
  );
}
